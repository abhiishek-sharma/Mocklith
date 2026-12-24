---
title: HTTP servers from scratch
level: basic
---

## Your first HTTP server
Every web framework for Node.js stands on one module, `node:http`. If you know it, no framework can surprise you, and you can explain what happens when a request arrives. So you first build servers with nothing else.

### What travels over the connection

HTTP is a conversation in text. The client sends a **request**: a method, a path, some headers, and sometimes a body. The server sends a **response**: a status code, headers and a body.

```text
GET /health HTTP/1.1              HTTP/1.1 200 OK
Host: example.com                 Content-Type: application/json
Accept: application/json          Content-Length: 11

                                  {"ok":true}
```

The **method** says what the client wants to do, such as `GET` for reading and `POST` for sending. The **status code** says how it went: 2xx is success, 3xx sends the client elsewhere, 4xx means the client made a mistake, and 5xx means the server failed. Headers describe the message. An empty line separates them from the body.

### A complete server

This program starts a server, asks itself two questions with `fetch`, and stops. In a real server you leave out the last part.

```javascript
import http from "node:http";
import { once } from "node:events";

const server = http.createServer((req, res) => {
  if (req.method === "GET" && req.url === "/health") {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ ok: true }));
    return;
  }
  res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
  res.end("Not found");
});

server.listen(0);
await once(server, "listening");
const base = `http://localhost:${server.address().port}`;

const good = await fetch(`${base}/health`);
console.log(good.status, await good.json());
const bad = await fetch(`${base}/nothing`);
console.log(bad.status, await bad.text());
server.close();
```

Output:
```text
200 { ok: true }
404 Not found
```

Step by step:

1. `createServer` takes a function, the **request handler**. It runs once for each request.
2. `req` is the request. It has `method`, `url` and `headers`. All header names are in lower case, so you read `req.headers["content-type"]`.
3. `res` is the response. `writeHead` sends the status and the headers. `end` sends the body and finishes.
4. `listen` opens a **port**, a number between 1 and 65535 that belongs to one program at a time. Port 0 means "any free port", which is useful in tests. A normal server uses a fixed one, such as 3000.

`req.url` holds only the path and the query, such as `/orders?page=2`, and not the host.

### Finish every response once

The most common mistakes in handlers have to do with `end`.

- If no path of the code calls `end`, the client waits until a time limit ends the connection.
- If two paths call it, the second one fails. Setting a header after the headers were sent throws `ERR_HTTP_HEADERS_SENT`. The usual cause is a missing `return` after a response, as in the example above.

> Write `return` after you send a response, even when it is the last line today. Someone will add code below it.

### Errors when starting

If the port is taken, the server emits an `error` event with the code `EADDRINUSE`. Another program, or an old copy of your own, is still running there. On Linux, ports below 1024 usually need special rights, and without them the code is `EACCES`.

```javascript
import http from "node:http";
import { once } from "node:events";

const first = http.createServer().listen(0);
await once(first, "listening");

const second = http.createServer();
second.on("error", (error) => {
  console.log(error.code);
  first.close();
});
second.listen(first.address().port);
```

Output:
```text
EADDRINUSE
```

The second argument of `listen` may be a host. `listen(3000, "127.0.0.1")` accepts only connections from the same computer. In a container you need `"0.0.0.0"` or no host at all, or nobody outside the container reaches the server.

### Connections stay open

Opening a connection costs time, so with HTTP/1.1 client and server keep it open for the next request. This is called **keep-alive**. The handler therefore runs once per request and not once per connection. A server also has time limits, such as `server.requestTimeout`, that protect it from clients that send their request very slowly on purpose.

### Trying it out

A browser sends only `GET` when you type an address. For everything else use `curl`:

```bash
curl -i http://localhost:3000/health
curl -i -X POST http://localhost:3000/orders \
  -H "content-type: application/json" \
  -d '{"item":"lamp"}'
```

`-i` shows the status and the headers too. While you develop, run the server with `node --watch server.js`, so that it restarts when you save.

### Exercise

Write a server that counts its requests. `GET /count` answers with JSON such as `{"count":2}`, where the number includes the present request. Every other path gives 404 and is not counted.

### Solution

```javascript
import http from "node:http";
import { once } from "node:events";

let count = 0;
const server = http.createServer((req, res) => {
  if (req.url !== "/count") {
    res.writeHead(404).end();
    return;
  }
  count += 1;
  res.writeHead(200, { "content-type": "application/json" });
  res.end(JSON.stringify({ count }));
});
server.listen(0);
await once(server, "listening");
const base = `http://localhost:${server.address().port}`;
await fetch(`${base}/count`);
await fetch(`${base}/other`);
console.log(await (await fetch(`${base}/count`)).text());
server.close();
```

Output:
```text
{"count":2}
```

No lock is needed, because only one piece of JavaScript runs at a time. But the number lives in the memory of one process. After a restart it is 0 again, and with several processes each has its own.

### Key points

- `http.createServer(handler)` runs the handler once per request.
- Header names in `req.headers` are in lower case, and `req.url` has no host.
- Every path through the handler must end the response exactly once. `return` after sending.
- `EADDRINUSE` means that another program uses the port.

### Questions

Question: What causes the error "Cannot set headers after they are sent to the client"?
Answer: The code sends a response and then tries to change its headers or send another one. Usually a return is missing after the first response, or a callback runs twice.

Question: A request to your server never gets an answer, and there is no error in the log. What do you check?
Answer: Whether every path through the handler calls res.end. A forgotten branch, a callback that never runs or a promise that never settles leaves the response open until a time limit closes it.

Question: Your server works on your computer but cannot be reached in a container. The log says it listens. What could be wrong?
Answer: It may listen on 127.0.0.1, which accepts only connections from inside the container. It must listen on 0.0.0.0. I would also check that the container's port is published.

## Reading queries, headers and bodies
A server that ignores its input can only repeat itself. The input arrives in three places: in the URL, in the headers and in the body. All three come from strangers, so read them with care.

### The URL

Do not cut `req.url` apart by hand. The class `URL` does it right, with all the rules for special characters. It needs a full address, and since `req.url` has no host, you pass any base.

```javascript
const url = new URL("/orders?status=open&page=2&tag=a&tag=b", "http://x");

console.log(url.pathname);
console.log(url.searchParams.get("status"), url.searchParams.get("size"));
console.log(url.searchParams.getAll("tag"));

const page = Number(url.searchParams.get("page") ?? "1");
console.log(page + 1);
```

Output:
```text
/orders
open null
[ 'a', 'b' ]
3
```

A value from the query is always a string, or `null` when it is missing. A name can appear several times, and `getAll` returns all of them.

### The body arrives in pieces

The headers are there when your handler starts. The body is not. It may still be on its way, in many chunks. `req` is a **readable stream**, which you can read with `for await`: the loop body runs once per chunk and waits for the next.

```javascript
import { Readable } from "node:stream";

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function readJson(req, limit = 100_000) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new HttpError(413, "Body is too large");
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new HttpError(400, "Body is not valid JSON");
  }
}

const fake = (...parts) => Readable.from(parts.map((p) => Buffer.from(p)));
console.log(await readJson(fake('{"item":', '"lamp"}')));
for (const [request, limit] of [[fake("{oops"), 100], [fake("123456"), 5]]) {
  await readJson(request, limit).catch((e) => console.log(e.status, e.message));
}
```

Output:
```text
{ item: 'lamp' }
400 Body is not valid JSON
413 Body is too large
```

`Readable.from` makes a stream from a list, so the function can be tried without a server. Three decisions in it matter:

- **There is a limit.** Without it, one client can send gigabytes and fill the memory of your server. Do not trust `Content-Length` alone, because a client may leave it out.
- **The chunks are joined first and decoded once**, so no character is cut in half.
- **Broken input gives a 4xx status.** The client made the mistake, so 500 would be wrong.

### What kind of body is it?

The header `content-type` tells you how to read the body.

| Content type | Sent by | How to read it |
|---|---|---|
| `application/json` | API clients | `JSON.parse` |
| `application/x-www-form-urlencoded` | plain HTML forms | `new URLSearchParams(text)` |
| `multipart/form-data` | forms with files | use a tested package |
| `text/plain` | anything | the text itself |

The value can have an addition, such as `application/json; charset=utf-8`, so do not compare the whole text. If the type is one you do not support, answer with 415.

### Headers and cookies

A header value is a string or `undefined`. A **cookie** is a small text that the browser stores for your site and sends back with each request. All cookies come in one header, separated by semicolons.

```javascript
function parseCookies(header = "") {
  const cookies = {};
  for (const part of header.split(";")) {
    const at = part.indexOf("=");
    if (at === -1) continue;
    const value = part.slice(at + 1).trim();
    cookies[part.slice(0, at).trim()] = value;
  }
  return cookies;
}
console.log(parseCookies("theme=dark; token=ab=c; broken"));
console.log(parseCookies(undefined));
```

Output:
```text
{ theme: 'dark', token: 'ab=c' }
{}
```

Only the first `=` separates the name from the value, because values can contain that character.

### Files in a request

A form with a file uses `multipart/form-data`. The body then holds several parts, separated by a line of text that the header names, and each part has headers of its own. Parsing this by hand is hard to do right, so use a package such as `busboy`, or `multer` with Express. Four rules hold for every upload:

- Limit the size and the number of files while the data arrives, not afterwards.
- Never use the client's file name on your disk. Create an id, and keep the name only as data.
- Check the first bytes of the content, not only the content type that the client sent.
- Store the files outside the folder with your code, best in an object store. Large files can go there directly from the browser, with a signed address that your server creates and that is valid for a few minutes.

### Do not believe headers

A client can write anything into a header. `user-agent`, `referer` and even `x-forwarded-for` can be invented. The last one is meant to carry the client's address when a proxy stands in front of your server. Believe it only if your own proxy sets it and no one can reach the server around the proxy.

### Exercise

Write `readPage(url)`. It takes the text of `req.url` and returns `{ page, size }`. Missing values become 1 and 20. Values that are not positive whole numbers throw an error with `status` 400. A `size` above 100 becomes 100.

### Solution

```javascript
function readPage(rawUrl) {
  const { searchParams } = new URL(rawUrl, "http://x");
  const read = (name, fallback) => {
    const text = searchParams.get(name);
    if (text === null) return fallback;
    const number = Number(text);
    if (!Number.isSafeInteger(number) || number < 1) {
      throw Object.assign(new Error(`${name} is not valid`), { status: 400 });
    }
    return number;
  };
  return { page: read("page", 1), size: Math.min(read("size", 20), 100) };
}

console.log(readPage("/orders"));
console.log(readPage("/orders?page=3&size=5000"));
try {
  readPage("/orders?page=-1");
} catch (error) {
  console.log(error.status, error.message);
}
```

Output:
```text
{ page: 1, size: 20 }
{ page: 3, size: 100 }
400 page is not valid
```

The upper limit protects the database. Without it, a client asks for a million rows at once.

### Key points

- Parse the URL with `new URL(req.url, base)` and read values from `searchParams`. They are strings.
- `req` is a stream. Collect the chunks, with a size limit, and decode once at the end.
- Broken JSON is 400, a body that is too large is 413, and a type that you do not support is 415.
- Headers, cookies and queries come from the client, so check them before use.

### Questions

Question: Why is there no req.body in plain Node.js?
Answer: The handler starts as soon as the headers have arrived. The body may still be on its way, so req is a readable stream. You or a middleware must collect the chunks and parse them.

Question: Why must a server limit the size of a request body?
Answer: Otherwise a client can send an endless body, and collecting it fills the memory until the process dies. The server should count bytes while reading and stop with 413 when the limit is passed.

Question: Can you rely on the x-forwarded-for header to block an address?
Answer: Only if a proxy that you control sets it and the server cannot be reached in another way. Otherwise the client can write any address into the header.

Question: Which status code do you send for JSON that cannot be parsed, and why not 500?
Answer: 400, because the client sent a wrong request. 500 says that the server failed, which would trigger alarms and make clients retry a request that can never work.

## Writing a small router and serving files
With three addresses, a few `if` lines are enough. With thirty, you need a **router**: a table that says which function handles which method and path. Building one shows you what a framework does for you.

### Matching a path with parameters

A route such as `/orders/:id` has a fixed part and a **parameter**. Split both the pattern and the path at the slashes and compare piece by piece.

```javascript
function matchPath(pattern, path) {
  const want = pattern.split("/");
  const have = path.split("/");
  if (want.length !== have.length) return null;
  const params = {};
  for (let i = 0; i < want.length; i++) {
    if (want[i].startsWith(":")) {
      if (have[i] === "") return null;
      params[want[i].slice(1)] = decodeURIComponent(have[i]);
    } else if (want[i] !== have[i]) {
      return null;
    }
  }
  return params;
}

console.log(matchPath("/orders/:id", "/orders/42"));
console.log(matchPath("/files/:name", "/files/my%20notes.txt"));
console.log(matchPath("/orders/:id", "/orders"));
```

Output:
```text
{ id: '42' }
{ name: 'my notes.txt' }
null
```

`decodeURIComponent` turns `%20` back into a space. Decode after the splitting. If you decode first, an encoded slash `%2F` inside a value would create a new piece. The function throws a `URIError` for broken input such as `%zz`, and a server should answer that with 400.

### The router

A route is an entry in a list. For a request, take the first entry whose method and path fit.

```javascript
class Router {
  routes = [];
  add(method, pattern, handler) {
    this.routes.push({ method, pattern, handler });
    return this;
  }
  find(method, path) {
    const allowed = [];
    for (const route of this.routes) {
      const params = this.match(route.pattern, path);
      if (!params) continue;
      if (route.method === method) {
        return { status: 200, handler: route.handler, params };
      }
      allowed.push(route.method);
    }
    return allowed.length ? { status: 405, allowed } : { status: 404 };
  }
  match(pattern, path) {
    const source = pattern.replace(/:(\w+)/g, "(?<$1>[^/]+)");
    return path.match(new RegExp(`^${source}$`))?.groups ??
      (pattern === path ? {} : null);
  }
}

const router = new Router()
  .add("GET", "/orders", () => "list")
  .add("GET", "/orders/new", () => "form")
  .add("GET", "/orders/:id", ({ id }) => `order ${id}`);

for (const [method, path] of [
  ["GET", "/orders/7"], ["GET", "/orders/new"],
  ["DELETE", "/orders"], ["GET", "/carts"],
]) {
  const { status, handler, params, allowed } = router.find(method, path);
  console.log(method, path, status, handler?.({ ...params }) ?? allowed ?? "");
}
```

Output:
```text
GET /orders/7 200 order 7
GET /orders/new 200 form
DELETE /orders 405 [ 'GET' ]
GET /carts 404 
```

This version turns the pattern into a regular expression with named groups, which is how several routers work inside. It leaves the parameters encoded, to stay short. Notice three points.

- **The order matters.** `/orders/new` is registered before `/orders/:id`. The other way round, the word `new` would be taken for an id.
- **404 and 405 differ.** 404 says that the path does not exist. 405 says that it exists but not with this method, and the response should have an `Allow` header with the valid methods.
- A list is searched from the top. With hundreds of routes, fast frameworks use a tree of path pieces instead.

### Sending files

A server often also sends images and style sheets. It needs the right **content type**, or a browser may refuse to use the file. And it should not read the whole file into memory. `createReadStream` reads it in pieces, and `pipeline` connects it with the response and handles errors.

```javascript
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { pipeline } from "node:stream/promises";
import path from "node:path";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};

async function sendFile(res, root, requested) {
  const full = path.resolve(root, `.${requested}`);
  const details = full.startsWith(root + path.sep)
    ? await stat(full).catch(() => null)
    : null;
  if (!details?.isFile()) return res.writeHead(404).end("Not found");
  res.writeHead(200, {
    "content-type": TYPES[path.extname(full)] ?? "application/octet-stream",
    "content-length": details.size,
    "x-content-type-options": "nosniff",
  });
  await pipeline(createReadStream(full), res);
}
```

The check with `startsWith` is the protection against `../` that you know from the lesson about paths. `root` must be an absolute path. Hidden files, such as `.env`, should never lie in a folder that you serve.

### Letting the browser keep files

A browser should not load the same style sheet for every page. Two headers control this.

- `Cache-Control: max-age=31536000, immutable` says that the browser may use its copy for a year without asking. This is right for files whose name contains a hash of the content, such as `app.3f9a1c.css`. When the content changes, the name changes too.
- `Cache-Control: no-cache` means "keep a copy, but ask me each time". It fits HTML pages. The question is cheap if you also send an **ETag**, a short mark for the present version of the file. The browser sends it back in the header `If-None-Match`. If it is still right, you answer with status 304 and no body.

`no-store` is the header that forbids keeping a copy at all. Use it for private data.

In production, a web server in front, such as Nginx, or a content delivery network usually sends the files. They are faster at it, and they handle caching and partial downloads.

### Exercise

Two routes are registered in this order: `GET /users/:id` and `GET /users/me`. A request for `/users/me` gives "User not found". Explain it and name two solutions.

### Solution

The router takes the first pattern that fits. `me` fits `:id`, so the first handler runs and looks for a user with the id `me`.

- Register `/users/me` before `/users/:id`.
- Or limit the parameter to digits in the pattern, or check it in the handler, so that `me` never counts as an id.

The first solution is the usual one. Put fixed paths before paths with parameters.

### Key points

- A router compares the method and the path of a request with a list of patterns and returns the handler and the parameters.
- Register fixed paths before patterns with parameters.
- 404 means an unknown path, and 405 means a known path with a wrong method.
- Send files as streams, with the right content type, and never outside the public folder.

### Questions

Question: What is the difference between 404 and 405?
Answer: 404 says that nothing exists at this path. 405 says that the path exists but does not support the method. A 405 response lists the supported methods in the Allow header.

Question: How would you implement a router with path parameters?
Answer: Store routes as method, pattern and handler. Turn each pattern into a list of pieces or a regular expression, where a piece with a colon matches any text without a slash. For a request, take the first match and pass the decoded parameters to the handler.

Question: Why is it bad to answer a file request with readFile and res.end?
Answer: The whole file is held in memory for each request, so large files and many users use a lot of it. A stream sends the file in small pieces, and pipeline slows the reading down when the client is slow.

## Calling other services with fetch
Your server is also a client. It asks a payment service, a weather service or another team's API. These calls fail in ways that a local function does not: the network is slow, the other side is down, or it answers with an error page. Code that works in a demo can bring down your whole server when a neighbor becomes slow.

### A call that checks everything

`fetch` is built into Node.js. It rejects only when there was no response at all. A 404 or a 500 is a normal result with `ok` set to `false`, so you must check it.

```javascript
import http from "node:http";
import { once } from "node:events";

const server = http.createServer((req, res) => {
  if (req.url === "/slow") return; // never answers
  const status = req.url === "/rates" ? 200 : 503;
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(status === 200 ? { eur: 0.9 } : { error: "busy" }));
});
server.listen(0);
await once(server, "listening");
const base = `http://localhost:${server.address().port}`;

async function getJson(url, { timeout = 3000 } = {}) {
  const response = await fetch(url, { signal: AbortSignal.timeout(timeout) });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(`${new URL(url).pathname} answered ${response.status}`);
  }
  return response.json();
}

console.log(await getJson(`${base}/rates`));
await getJson(`${base}/broken`).catch((e) => console.log(e.message));
await getJson(`${base}/slow`, { timeout: 50 }).catch((e) => console.log(e.name));
server.closeAllConnections();
server.close();
```

Output:
```text
{ eur: 0.9 }
/broken answered 503
TimeoutError
```

**Always set a time limit.** The default limits of `fetch` in Node.js are minutes long. If a neighbor hangs, each of your requests hangs too, they pile up, and soon your own server is out of memory or connections. `AbortSignal.timeout` covers the whole call, including the reading of the body.

If you do not read the body, cancel it, as in the error branch. Otherwise the connection may stay reserved for a body that nobody wants.

### Trying again

Some failures pass by themselves: a restart, a short overload, a lost connection. A second try helps then. But a careless loop makes things worse, because a thousand clients that repeat at once keep the weak service down. Good retries follow four rules:

1. Only for failures that can pass: no response, 429 and 5xx. A 400 will fail forever.
2. Only for requests that may safely run twice. `GET` is safe. For a payment, the first try may have worked although the answer was lost. Send an **idempotency key**, an id with which the other side recognizes a repeat, if it supports that.
3. Wait longer after each failure. This is **exponential backoff**: 100, 200, 400 milliseconds. Add a random part, called **jitter**, so that clients do not all return at the same moment.
4. Stop after a few tries.

```javascript
import { setTimeout as sleep } from "node:timers/promises";

async function retry(work, { tries = 3, delay = 10, canRetry } = {}) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await work(attempt);
    } catch (error) {
      if (attempt >= tries || !canRetry(error)) throw error;
      const longest = delay * 2 ** (attempt - 1);
      await sleep(longest / 2 + Math.random() * (longest / 2));
    }
  }
}

const canRetry = (error) => error.status === undefined || error.status >= 500;
const failing = (status, goodFrom) => (attempt) => {
  console.log(`attempt ${attempt}`);
  if (attempt >= goodFrom) return "done";
  throw Object.assign(new Error("failed"), { status });
};

console.log(await retry(failing(503, 3), { canRetry }));
await retry(failing(400, 3), { canRetry }).catch((e) => console.log(e.status));
```

Output:
```text
attempt 1
attempt 2
attempt 3
done
attempt 1
400
```

When a 429 or 503 response has a `Retry-After` header, wait as long as it says.

### Failing on purpose

If a service has failed fifty times in a row, the next call will probably fail too, after a full time limit. A **circuit breaker** counts failures. After too many, it refuses new calls at once for a while, and then lets a single one through as a test. Your users get a quick answer, and the other side can recover.

Ask also what your page can do without the answer. Perhaps yesterday's exchange rate is better than an error page. Deciding this in advance is called **graceful degradation**.

### Reusing connections

Opening a secure connection takes several trips over the network. The built-in `fetch` keeps connections open and reuses them. The older `http.request` does so too through its **agent**, an object that manages a pool of connections. Do not create a new agent or client object for each request, because every new one starts with an empty pool.

### Exercise

A colleague writes this for a checkout page. Name four problems.

```javascript
async function pay(order) {
  while (true) {
    const res = await fetch("https://pay.example.com/charges", {
      method: "POST",
      body: JSON.stringify(order),
    });
    const data = await res.json();
    if (data.ok) return data;
  }
}
```

### Solution

- There is no time limit, so a hanging service blocks the checkout.
- It repeats forever and without a pause, even for errors that cannot pass, such as a refused card.
- A charge is not safe to repeat. If the first answer was lost, the customer pays twice. An idempotency key is needed.
- The status is never checked, and an error page that is not JSON makes `res.json()` throw. The `content-type` header is missing as well.

### Key points

- `fetch` rejects only without a response, so check `response.ok`.
- Give every call to another service a time limit.
- Retry only failures that can pass and requests that are safe to repeat, with growing and random pauses and a maximum.
- Reuse connections, and decide what your service does when a neighbor is down.

### Questions

Question: One slow service made your whole API unavailable. How can that happen in a non-blocking system?
Answer: The event loop is free, but each request waits for the slow call. They pile up and hold memory, sockets and database connections, until the process runs out of one of them. A short time limit and a circuit breaker keep the damage small.

Question: What is exponential backoff with jitter?
Answer: After each failure the client waits longer, for example twice as long, and adds a random part. The growing pause lets the service recover, and the random part keeps many clients from returning at the same moment.

Question: Which requests may you retry automatically?
Answer: Those that have the same effect when they run twice, such as GET, PUT and DELETE. A POST that creates something can be retried only with an idempotency key that the server uses to recognize the repeat.
