---
title: HTTP foundations
level: basic
---

## What an API is and what REST means
A program often needs data or work from another program. A weather app needs forecasts, and a shop needs a payment service. An **API**, an application programming interface, is the agreed way to ask. A **web API** does this over HTTP, the same protocol that browsers use for pages. The answer is not a page for people but data for programs, mostly in the format JSON.

### A first conversation

The program that asks is the **client**. The program that answers is the **server**. This is the whole exchange for one order:

```http
GET /orders/17 HTTP/1.1
Host: api.example.com
Accept: application/json

HTTP/1.1 200 OK
Content-Type: application/json

{"id": 17, "status": "paid", "total": "24.90"}
```

The first part is the request: a method (`GET`), an address and some headers. The second part is the response: a status code (`200`), headers and a body. The next lesson looks at each piece.

### What REST is

**REST**, representational state transfer, is a style for building such APIs. It is not a protocol and not a library. It describes a few rules that made the web itself grow so large:

1. **Client and server are apart.** The client knows the interface, not the database behind it. Both can change on their own.
2. **Stateless.** Each request contains everything that is needed to understand it. The server remembers no conversation between requests.
3. **Cacheable.** An answer says whether it may be stored and reused.
4. **One uniform interface.** Things have addresses, and a small set of methods works on all of them.
5. **Layers.** A proxy, a cache or a load balancer can stand between, and the client need not know.
6. **Code on demand.** A server may send code, such as JavaScript. This rule is optional.

The central idea is the **resource**: anything that is worth naming, such as an order, a user or a search result. Each resource has an address, a URL. The client never gets the resource itself, only a **representation** of it, for example a JSON text that describes its present state. That is where the name comes from.

### Stateless in practice

Stateless does not mean that the server has no database. Orders are stored, of course. It means that the server does not keep where one client stands in a conversation. There is no "as I said before". If the client wants page 3, it says page 3. If it must prove who it is, it sends the proof with each request.

The gain is large. Any of ten servers can answer any request, so you can add servers, and one can die without anyone noticing. The price is that some data, such as the login token, is sent again and again.

### RPC, the other habit

Many APIs are not built around things but around calls:

| Call style | REST style |
|---|---|
| `POST /createOrder` | `POST /orders` |
| `GET /getOrder?id=17` | `GET /orders/17` |
| `POST /cancelOrder` with `{"id": 17}` | `DELETE /orders/17` or a cancellation resource |
| `GET /listOrdersOfUser?u=5` | `GET /users/5/orders` |

The left side is called **RPC**, remote procedure call. Each function has its own name, so a client must learn each. On the right, a client that knows how one resource works can guess the others. Caches and proxies also understand the right side, because the methods have a fixed meaning.

### How strict should you be?

People speak of levels. At the lowest, there is one address, and all calls go there. Then come separate addresses for resources, and then the correct use of methods and status codes. At the highest, answers contain links that tell the client what it can do next. This last rule is called **HATEOAS**, hypermedia as the engine of application state.

```json
{
  "id": 17,
  "status": "paid",
  "links": {"self": "/orders/17", "refund": "/orders/17/refunds"}
}
```

In theory, only an API with such links is truly REST. In practice, most good APIs stop one step earlier and add a few links where they help, for example to the next page. When someone in an interview asks whether your API is RESTful, say which rules you follow and why. Do not argue about the word.

### Exercise

Which rule of REST does each design break? 1. The server stores the filter from the first request, and later requests only say "next page". 2. `GET /orders/17/delete` removes an order. 3. The answer contains the names of the database tables, and clients use them.

### Solution

1. It breaks statelessness. The second request makes no sense without the first, so it must reach the same server or shared memory. Send the filter each time, or put it into the link for the next page. 2. It breaks the uniform interface, because GET only reads. A crawler or a browser that loads links early could delete orders. 3. It breaks the separation of client and server. If a table is renamed, all clients break. The representation should be a design of its own.

### Key points

- An API is an agreed interface between programs, and a web API uses HTTP and mostly JSON.
- REST is a style: resources with addresses, a uniform set of methods, and stateless requests.
- The client gets a representation of a resource, not the resource and not a database row.
- Stateless means that every request carries what is needed to understand it.

### Questions

Question: What does stateless mean in REST, and what is its advantage?
Answer: Each request carries everything that the server needs, such as the login proof and the filter. The server keeps no conversation. So any server can answer any request, which makes it easy to add servers and to survive the loss of one.

Question: What is the difference between a resource and a representation?
Answer: The resource is the thing itself, such as order 17. A representation is one description of its state, for example as JSON or as PDF. The same resource can have several, and the client only ever sees representations.

Question: How does REST differ from RPC?
Answer: RPC names actions, such as createOrder, and each has its own rules. REST names things and uses the same few HTTP methods for all of them. Clients, caches and tools then understand much of the API without reading its documentation.

Question: What is HATEOAS, and do real APIs use it?
Answer: Answers contain links to the possible next steps, so a client follows links and builds no addresses itself. Few APIs do it fully, because most clients are written for fixed steps. Links for the next page or for a related object are common and useful.

## Requests and responses in detail
Everything in a REST API happens in HTTP messages. If you can read them, you can find most problems in minutes. This lesson takes one apart and shows the tool that every developer uses to send them by hand.

### The address

```text
https :// api.example.com :443 /v1/orders/17/lines ?sort=price&limit=20 #top
scheme    host            port path                query                fragment
```

- The **scheme** is `https`. Plain `http` sends everything readable for others on the way, so do not use it for an API.
- The **port** is 443 for HTTPS and is normally left out.
- The **path** names the resource.
- The **query** holds options as pairs, divided by `&`.
- The **fragment** stays in the browser and never reaches the server.

Some characters have a meaning in an address, so they must be **encoded** as `%` and two hex digits when they are part of a value. A space becomes `%20`, and `&` becomes `%26`. Never join addresses by hand. Every language has a function for it:

```python
from urllib.parse import parse_qs, quote, urlencode, urlsplit

query = urlencode({"q": "salt & pepper", "limit": 5})
address = f"https://api.example.com/items/{quote('50%/large', safe='')}?{query}"
print(address)

parts = urlsplit(address)
print(parts.path)
print(parse_qs(parts.query))
```

Output:
```text
https://api.example.com/items/50%25%2Flarge?q=salt+%26+pepper&limit=5
/items/50%25%2Flarge
{'q': ['salt & pepper'], 'limit': ['5']}
```

In a query, `+` is another way to write a space. Without the encoding, the server would read `pepper` as a parameter of its own.

### The request

```http
POST /v1/orders HTTP/1.1
Host: api.example.com
Authorization: Bearer 7d9f...
Content-Type: application/json
Accept: application/json

{"product_id": 7, "quantity": 2}
```

The first line has the method, the path and the version of the protocol. Then come **headers**, one per line, as name and value. An empty line ends them. After it comes the **body**, if there is one. Header names do not care about capital letters.

| Request header | Tells the server |
|---|---|
| `Host` | which site is meant, since one server can have many |
| `Authorization` | who is calling |
| `Content-Type` | the format of the body that I send |
| `Accept` | the formats that I understand |
| `Accept-Language` | the languages that I prefer |
| `User-Agent` | which program I am |
| `If-None-Match` | I have this version already |

Do not mix up `Content-Type` and `Accept`. The first describes what is in this message, and the second is a wish for the answer.

### The response

```http
HTTP/1.1 201 Created
Content-Type: application/json
Location: /v1/orders/18
Cache-Control: no-store
X-Request-ID: 5f0c21

{"id": 18, "product_id": 7, "quantity": 2, "status": "new"}
```

The first line has the **status code**, a number for programs, and a short text for people. `Location` gives the address of the new order. A request id is a custom header that helps to find this call in the logs of the server. Ask for it when you report a problem.

### Choosing a format

One resource can have several representations. The client names its wishes in `Accept`, and the server picks one and says so in `Content-Type`. This is **content negotiation**. An invoice might come as `application/json` for programs and as `application/pdf` for people. If the server cannot offer any wished format, the answer is 406. If the client sends a body in a format that the server does not read, it is 415. When the answer depends on `Accept`, add `Vary: Accept`, so that caches keep the versions apart.

### curl

`curl` sends requests from the command line. It is installed nearly everywhere, and API documentation uses it for examples.

```bash
curl https://api.example.com/v1/orders/17
curl -i https://api.example.com/v1/orders/17
curl -X POST https://api.example.com/v1/orders \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"product_id": 7, "quantity": 2}'
```

| Option | Effect |
|---|---|
| `-i` | show the response headers too |
| `-v` | show everything, also the request and the TLS connection |
| `-X PATCH` | choose the method, needed only when it is not GET or POST |
| `-H` | add a header |
| `-d` | send a body, which makes the method POST |
| `--json` | like `-d`, and it sets the JSON headers |
| `-o file` | write the body into a file |
| `-w '%{http_code}'` | print the status at the end |
| `-L` | follow redirects |

`-d` alone sends the content type of a web form, not JSON. This is why a call that "looks right" often gets 415 or 422.

### One connection, many requests

Opening a connection costs time: first TCP, then TLS for the encryption. With HTTP/1.1, a connection stays open and carries one request after the other. HTTP/2 sends many at the same time over one connection. HTTP/3 does the same over the protocol QUIC, which copes better with lost packets. The meaning of methods, headers and codes is the same in all versions, so your API design does not change.

### Exercise

A partner sends you this call and says that your API ignores the note. What went wrong, and what does your server receive?

```text
curl "https://api.example.com/v1/items?name=nuts & bolts&note=big#1"
```

### Solution

Spaces and `&` are not encoded, so `name` ends before the first `&`. `#` begins the fragment, which is never sent, so the note is only `big`. The space also breaks the address, and some tools refuse it. Correct is `?name=nuts%20%26%20bolts&note=big%231`. With curl, let the tool do it: `curl -G https://api.example.com/v1/items --data-urlencode "name=nuts & bolts" --data-urlencode "note=big#1"`.

### Key points

- A request has a method, a path, headers and perhaps a body. A response has a status, headers and perhaps a body.
- `Content-Type` describes this message, and `Accept` is a wish for the answer.
- Values in addresses must be encoded, best by a library.
- `curl -i` and `curl -v` show what is really sent and received.

### Questions

Question: What is the difference between the headers Content-Type and Accept?
Answer: Content-Type names the format of the body in this message, in requests and in responses. Accept is sent by the client and lists the formats that it can read. The server answers 415 if it cannot read the body and 406 if it cannot offer a wished format.

Question: Why does the part after # in an address never appear in the server's log?
Answer: It is the fragment, which only the client uses, for example to jump to a place in a page. Browsers and HTTP libraries do not send it.

Question: Your curl command with -d gets 415 from a JSON API. Why?
Answer: With -d, curl sets the content type of a web form. The server expects application/json. Add the header with -H, or use the option --json.

Question: Does moving from HTTP/1.1 to HTTP/2 change the design of a REST API?
Answer: No. Methods, status codes and headers mean the same. HTTP/2 carries many requests at once over one connection, so several small requests cost less than before.

## Methods and what they promise
The method says what the client wants to do. Each method also makes a promise that clients, caches and proxies rely on. Two words describe these promises, and interviewers love both: **safe** and **idempotent**.

### The methods

| Method | Meaning | Safe | Idempotent | Body |
|---|---|---|---|---|
| `GET` | read | yes | yes | no |
| `HEAD` | like GET, but only the headers | yes | yes | no |
| `OPTIONS` | what is possible here? | yes | yes | no |
| `POST` | create, or start something | no | no | yes |
| `PUT` | put this here, replace what was there | no | yes | yes |
| `PATCH` | change a part | no | not promised | yes |
| `DELETE` | remove | no | yes | no |

**Safe** means that the client asks for no change. Reading an order does not alter it. The server may still write a log or count the visit. That is its own business.

**Idempotent** means that sending the same request several times leaves the server in the same state as sending it once.

```python
orders = {17: {"status": "new"}}
next_id = 18


def put(order_id, data):
    orders[order_id] = data


def delete(order_id):
    return 204 if orders.pop(order_id, None) else 404


def post(data):
    global next_id
    orders[next_id] = data
    next_id += 1


for _ in range(2):
    put(17, {"status": "paid"})
print(orders)
print(delete(17), delete(17), orders)
for _ in range(2):
    post({"status": "new"})
print(orders)
```

Output:
```text
{17: {'status': 'paid'}}
204 404 {}
{18: {'status': 'new'}, 19: {'status': 'new'}}
```

PUT twice gives the same state. DELETE twice too: the order is gone. Note that the second DELETE **answers** differently, 404 instead of 204. That does not matter, because idempotent speaks about the state and not about the answer. POST twice makes two orders.

### Why this matters

Networks fail. The client sends a request, and the connection breaks before the answer arrives. Did the server do the work or not? The client cannot know.

With an idempotent method, it simply sends the request again. HTTP libraries, browsers and proxies do this on their own. With POST, a repetition could charge a card twice. A later lesson shows how an idempotency key makes a POST safe to repeat.

The promise only holds if you keep it. If your PUT handler adds a line to a history each time, or your GET handler deletes an entry, you break something that others rely on. Search engines, link previews and prefetching browsers call GET addresses whenever they like. A link such as `GET /orders/17/cancel` will be called by one of them some day.

### PUT or POST to create

The question is who chooses the address.

- `POST /orders`: the **server** chooses the new address and returns it in `Location`. This is the usual way.
- `PUT /users/mina/settings/theme`: the **client** knows the address. If nothing was there, it is created (201). If something was, it is replaced (200 or 204).

If clients create ids themselves, for example UUIDs, `PUT /orders/5f0c...` creates an order idempotently. That solves the problem of repetition elegantly.

### PUT or PATCH to change

PUT sends the **whole** new state. What is missing in the body is missing afterwards. PATCH sends only what should change. Many APIs offer only PATCH, because clients rarely know all fields. A later lesson compares both in detail.

Is PATCH idempotent? It depends on the content. `{"status": "paid"}` gives the same result twice. "Add 5 to the amount" does not. So the standard does not promise it, and clients should not repeat it blindly.

### Bodies in GET and DELETE

A GET with a body has no defined meaning. Many servers, proxies and libraries drop it. Put filters into the query string. If a search is too large for that, an address is limited to some thousands of characters in practice. Then `POST /order-searches` with a body is an accepted exception. You lose caching, and you say so in the documentation.

DELETE with a body has the same problem. To delete many things at once, use a POST to a resource made for it.

### OPTIONS and HEAD

`OPTIONS` answers with the header `Allow`, which lists the methods. Browsers use it before requests to other sites, as part of CORS. `HEAD` lets a client learn the size or the version of a file without loading it. Most frameworks answer both for you.

If a method does not exist for an address, answer **405** with an `Allow` header, not 404. The address is right, only the method is wrong.

### Exercise

Decide for each: safe, idempotent, both or neither? 1. `POST /carts/5/items` adds one more apple. 2. `PUT /carts/5/items/apple` with `{"quantity": 3}`. 3. `GET /reports/today`, which creates the report if it does not exist yet. 4. `DELETE /messages/latest`.

### Solution

1. Neither. Twice means two more apples. 2. Idempotent, not safe. The quantity is 3 however often you send it. 3. Both, if creating the report is only an inner detail, like filling a cache. The client did not ask for a change. 4. This one breaks the promise. Each call deletes a different message, so two calls remove two. DELETE should name one fixed thing, such as `/messages/812`.

### Key points

- Safe methods ask for no change: GET, HEAD, OPTIONS.
- Idempotent methods can be repeated without a further effect: the safe ones, PUT and DELETE.
- Idempotent is about the state on the server, not about getting the same answer.
- POST creates where the server chooses the address, and PUT where the client knows it.

### Questions

Question: What is the difference between safe and idempotent?
Answer: Safe means that the request asks for no change at all, like GET. Idempotent means that repeating it has no further effect after the first time, like PUT and DELETE. Every safe method is idempotent, but not the other way round.

Question: A request timed out, and you do not know whether it arrived. Why does it matter whether it was a PUT or a POST?
Answer: PUT is idempotent, so you can send it again and end in the same state. A repeated POST may create a second order or payment, unless the API offers an idempotency key.

Question: The second DELETE of the same order returns 404. Is DELETE still idempotent?
Answer: Yes. Idempotent describes the state of the server, and that is the same after one or two calls: the order is gone. The status code may differ.

Question: Why must a GET request never change data?
Answer: Browsers, crawlers, link previews and caches call GET addresses on their own and repeat them freely, because the method promises to be safe. A GET that deletes or pays would be triggered by accident.

## Status codes that tell the truth
The status code is the first thing that a client looks at. Programs decide by it: go on, try again, sign in, or give up. A wrong code leads them to a wrong decision.

### The five groups

| Group | Meaning | Who must act |
|---|---|---|
| 1xx | still working | nobody, rarely seen |
| 2xx | success | nobody |
| 3xx | look elsewhere, or use your copy | the client |
| 4xx | something is wrong with the request | the client must change it |
| 5xx | the server failed | the server's team, and the client may try again |

If a client does not know a code such as 418, it treats it like the first of its group. So the first digit must always be right.

### The codes you need

| Code | Use it when |
|---|---|
| 200 OK | here is the result |
| 201 Created | something new exists, its address is in `Location` |
| 202 Accepted | I will do it later |
| 204 No Content | done, there is nothing to say |
| 301, 308 | moved for good |
| 302, 307 | moved for now |
| 304 Not Modified | your copy is still right |
| 400 Bad Request | I cannot understand this |
| 401 Unauthorized | I do not know who you are |
| 403 Forbidden | I know you, and you may not |
| 404 Not Found | there is nothing here |
| 405 Method Not Allowed | not with this method |
| 409 Conflict | it clashes with the present state |
| 410 Gone | it was here and will not come back |
| 412 Precondition Failed | your version is old |
| 415 Unsupported Media Type | I do not read this format |
| 422 Unprocessable Content | readable, but the values break a rule |
| 429 Too Many Requests | slow down |
| 500 Internal Server Error | we have a bug |
| 502 Bad Gateway | the service behind me gave nonsense |
| 503 Service Unavailable | not now, try later |
| 504 Gateway Timeout | the service behind me was too slow |

### Pairs that people mix up

**401 and 403.** 401 has a confusing name. It means "not authenticated": no proof, or a wrong or old one. Signing in may help. It should carry the header `WWW-Authenticate`, which names the way to sign in. 403 means that the server knows who you are, and the answer is no. Signing in again does not help.

**404 instead of 403.** If a stranger asks for someone's private order, 403 confirms that it exists. Many APIs answer 404 to give nothing away. Decide once, and do the same everywhere.

**400 and 422.** 400 is for a body that cannot be read, such as broken JSON. 422 is for readable data that breaks a rule, such as a quantity of -1. Many APIs use 400 for both, which is fine. Be consistent, and let the body explain the details.

**409 and 422.** 422 means that the request is wrong in itself. It will fail tomorrow too. 409 means that the present state stands in the way: the email is taken, or the order is already sent.

**301 and 308, 302 and 307.** After 301 and 302, many clients change a POST into a GET. 308 and 307 forbid that. Use them for APIs.

**500 and 503.** 500 is an unexpected failure. 503 is a known state, such as maintenance or overload. Add `Retry-After: 120`, so clients know when to come back.

### What a client does with it

```python
def next_step(status: int, method: str) -> str:
    if 200 <= status < 300:
        return "use the result"
    if status == 304:
        return "use the stored copy"
    if status == 401:
        return "sign in again, once"
    if status in (408, 429, 502, 503, 504):
        safe_to_repeat = method in ("GET", "HEAD", "PUT", "DELETE")
        return "wait and repeat" if safe_to_repeat else "check before repeating"
    if 400 <= status < 500:
        return "do not repeat, repair the request"
    return "report an error"


for status, method in [(204, "PUT"), (503, "GET"), (503, "POST"), (422, "POST")]:
    print(status, method, "->", next_step(status, method))
```

Output:
```text
204 PUT -> use the result
503 GET -> wait and repeat
503 POST -> check before repeating
422 POST -> do not repeat, repair the request
```

This is why truth matters. Look at the common sin:

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"success": false, "error": "Card declined"}
```

A library says "all well". Monitoring shows no errors while every payment fails. A cache may store the failure. Every client needs special code to look into the body. If it failed, say so in the status.

The other direction is as bad. A 500 for a wrong input tells the client to try again, which will never work, and it wakes the server's team at night for a typing mistake of a customer.

### An empty list is not a 404

`GET /orders?status=lost` with no matches is a **success**: 200 with an empty list. The collection exists, and it happens to have nothing that fits. `GET /orders/999`, on the other hand, names one thing that does not exist, so 404.

### Exercise

Choose the code: 1. A new user's name is taken. 2. The JSON lacks a bracket. 3. The report will be ready in a minute. 4. The token has ended. 5. The database is not reachable. 6. A normal user calls an admin address. 7. The order was deleted successfully, with no body.

### Solution

1. 409, since the name clashes with an existing one. 422 is also seen. 2. 400. 3. 202, with an address where the client can ask. 4. 401. 5. 503, or 500 if the code did not expect it. 6. 403, or 404 if the address should stay hidden. 7. 204.

### Key points

- 4xx means that the client must change something, and 5xx that the server failed.
- 401 is about who you are, and 403 about what you may do.
- Never send 200 with an error inside.
- An empty search result is 200 with an empty list.

### Questions

Question: What goes wrong when an API returns 200 with an error message in the body?
Answer: Clients, caches and monitoring decide by the status code, so they take the failure for a success. Errors stay invisible, a cache may keep the wrong answer, and each client needs special code to detect problems.

Question: When do you use 409 and when 422?
Answer: 422 when the data itself breaks a rule and would always fail, such as a negative quantity. 409 when the data is fine but clashes with the present state, such as a name that is taken. After the state changes, the same request could succeed.

Question: What is the difference between 502, 503 and 504?
Answer: 502 means that a proxy got an invalid answer from the service behind it, often because that service crashed. 504 means that it got no answer in time. 503 means that the service itself says it cannot answer now, for example during overload.

Question: A search finds nothing. Which status do you return?
Answer: 200 with an empty list. The collection exists and the search worked. 404 is for an address that names one missing thing.
