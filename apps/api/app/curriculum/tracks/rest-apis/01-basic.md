---
title: The basics
level: basic
---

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

### Key points

- The path names the resource and the HTTP method says what to do with it.

### Questions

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

### Key points

- PUT is idempotent, so repeating it leaves the same result as one call.

### Questions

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

### Key points

- Clients, caches and monitoring decide by the status code, so they treat the failure as success.

### Questions

Question: What goes wrong when an API returns status 200 with an error message in the body?
Answer: Clients, caches and monitoring decide by the status code, so they treat the failure as success. Errors stay hidden, wrong responses may be cached, and each client needs special code to detect problems.
