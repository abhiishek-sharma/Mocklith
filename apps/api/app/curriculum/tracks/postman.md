---
title: Postman and curl
group: tools
summary: Send, save, test and debug HTTP requests from an app or the terminal.
aliases: Postman, cURL, Newman
---

# Basic

## A first request with curl
`curl` sends an HTTP request from the terminal and prints the response body. It is on almost every system, so a curl command is the easiest way to share a request in a bug report or a script. Use `-i` to see the status and headers too, `-H` to add a header, `-X` to choose a method and `-d` to send a body. With `-d`, curl switches to `POST` by itself and labels the body as form data, so JSON needs its own header, or the shorter `--json` option in newer versions. Put URLs in quotes. Without them, the shell treats `&` in the address as "run in the background" and cuts the request short.

```bash
curl -i "https://api.example.com/orders?status=open&limit=5"

curl -X POST "https://api.example.com/orders" \
  -H "Content-Type: application/json" \
  -d '{"item": "pen", "quantity": 2}'
```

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

Question: What should you check before you export a Postman collection and send it to someone?
Answer: Look for secrets and personal data in the headers, bodies, variables and saved example responses. A saved request often holds a real token or real customer data that you used while testing.

# Intermediate

## Variables and environments
A variable, written `{{baseUrl}}`, keeps a value in one place. An environment is a set of variables, such as one for your computer and one for the test system. Change the environment and the same requests go to another server. When a name exists in several places, the narrower scope wins, so a collection variable is hidden by an environment variable with the same name. This is a common reason for "I changed the value and nothing happened". A script can save a value from one response, such as a new order's id, and the next request uses it. Keep secrets in values that stay on your computer or in Postman's vault, not in shared values.

```javascript
// Script that runs after the response of POST {{baseUrl}}/orders
const order = pm.response.json();
pm.environment.set("orderId", order.id);
```

Question: You changed baseUrl in the collection, but requests still go to the old server. What do you check?
Answer: Check whether the selected environment also defines baseUrl. The environment has a narrower scope than the collection, so its value wins.

## Writing tests for responses
In Postman, scripts written in JavaScript can run after each response and check it. `pm.test` gives a check a name, and inside it you compare the status, the headers or the body. Check what clients rely on: the status, the important fields and their types, and that a request without a token is refused. Do not compare the whole body with a saved copy. Times and ids change, and the test then fails for no real reason. Test error cases as well, since most collections cover only the good path. Keep each request able to run without the ones before it where you can. Long chains break at the first failure and hide the rest.

```javascript
pm.test("returns the created order", () => {
  pm.response.to.have.status(201);
  const order = pm.response.json();
  pm.expect(order.id).to.be.a("number");
  pm.expect(order.quantity).to.eql(2);
});

pm.test("answers in under one second", () => {
  pm.expect(pm.response.responseTime).to.be.below(1000);
});
```

Question: Why is it a weak test to compare the whole response body with a saved copy?
Answer: Values such as ids and times change with each call, so the test fails although the API is fine. Check the status, and the fields and types that clients rely on, instead.

# Advanced

## Running API checks in the build
A collection that people run by hand is soon forgotten. Newman, or Postman's own command line tool, runs an exported collection without the app and ends with an exit code that is not zero when a test fails, so a build can stop on it. Pass addresses and tokens in from the build's secret store. Run against a system whose data you control. Each run should create what it needs and remove it, or two builds at the same time will disturb each other.

Know the limits. These checks are slower than tests inside the code and tell you less about the cause of a failure. The exported file is long JSON that is hard to review, so some teams prefer API tests written as normal code. Use a small collection as a smoke test after each release, and keep the detailed cases closer to the code. With curl in scripts, add `--fail`, because curl ends with success even for a 404 or 500 answer by default.

```bash
newman run shop.postman_collection.json \
  --environment test.postman_environment.json \
  --env-var "token=$API_TOKEN" --bail

curl --fail --silent --show-error --max-time 10 \
  "https://api.example.com/health"
```

Question: A deploy script calls a health URL with curl. The server answers 500, but the script goes on. Why?
Answer: By default curl counts any complete HTTP answer as success, whatever the status. With the fail option it returns an error exit code for statuses of 400 and above, so the script can stop.

## Finding where a slow or failing request breaks
When a request fails, find out which step failed: the name lookup, the TCP connection, the TLS handshake, or the server's work. `curl -v` shows each step, the certificate and the headers in both directions. "Could not resolve host" is DNS. "Connection refused" means you reached the machine but nothing listens on that port. A timeout while connecting often means that a firewall drops the packets. `-w` prints times. They count from the start, so the server's own work is roughly the time to the first byte minus the time when TLS was ready.

`--resolve` sends a host name to an address you choose, which lets you test one server behind a load balancer or a new server before DNS changes. If curl works and the browser does not, think of cookies, cached answers or cross origin rules, which curl does not apply. Remember that verbose output can show tokens, so clean it before you share it. Do not use `-k` to silence a certificate error, because that turns off the check that protects you.

```bash
curl -o /dev/null -s -w \
  'dns %{time_namelookup}\nconnect %{time_connect}\ntls %{time_appconnect}\nfirst byte %{time_starttransfer}\ntotal %{time_total}\n' \
  "https://api.example.com/orders"

curl -v --resolve api.example.com:443:192.0.2.10 \
  "https://api.example.com/health"
```

Question: A request works in curl but fails in the browser with a cross origin error. Why can both be right?
Answer: The browser enforces cross origin rules to protect users and blocks a page from reading the answer unless the server allows that origin. Curl does not apply these rules, so the same server answer is shown.
