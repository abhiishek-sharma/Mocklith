---
title: The basics
level: basic
---

## A first request with curl
`curl` sends an HTTP request from the terminal and prints the response body. It is on almost every system, so a curl command is the easiest way to share a request in a bug report or a script. Use `-i` to see the status and headers too, `-H` to add a header, `-X` to choose a method and `-d` to send a body. With `-d`, curl switches to `POST` by itself and labels the body as form data, so JSON needs its own header, or the shorter `--json` option in newer versions. Put URLs in quotes. Without them, the shell treats `&` in the address as "run in the background" and cuts the request short.

```bash
curl -i "https://api.example.com/orders?status=open&limit=5"

curl -X POST "https://api.example.com/orders" \
  -H "Content-Type: application/json" \
  -d '{"item": "pen", "quantity": 2}'
```

### Key points

- With -d, curl marks the body as form data unless you say otherwise.

### Questions

Question: You send JSON with curl -d and the server answers that it cannot read the body. What is a likely reason?
Answer: With -d, curl marks the body as form data unless you say otherwise. Add a Content-Type header with application/json, or use the --json option, so the server parses it as JSON.

## Saving requests in a Postman collection
Postman is an app for building and sending requests with forms instead of command line options. You choose the method, enter the URL, headers and body, and look at the formatted response. A collection is a saved group of requests, with folders, descriptions and example responses, so it can act as living documentation for an API. Teammates can open the same collection, and Postman can import an OpenAPI file or a curl command to start one. It can also show any request as curl. Before you share or export a collection, look for tokens and customer data in headers, bodies and saved examples. They are easy to forget there.

```text
Shop API (collection)
  Orders (folder)
    GET   {{baseUrl}}/orders
    POST  {{baseUrl}}/orders
    GET   {{baseUrl}}/orders/{{orderId}}
  Users (folder)
    GET   {{baseUrl}}/users/me
```

### Key points

- Look for secrets and personal data in the headers, bodies, variables and saved example responses.

### Questions

Question: What should you check before you export a Postman collection and send it to someone?
Answer: Look for secrets and personal data in the headers, bodies, variables and saved example responses. A saved request often holds a real token or real customer data that you used while testing.
