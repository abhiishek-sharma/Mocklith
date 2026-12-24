---
title: Express apps and REST design
level: intermediate
---

## Routes and responses in Express
You have written a router by hand. **Express** is the most widely used framework for Node.js, and it gives you that router, short methods for responses, and a way to share work between routes. It is small on purpose. Everything else, such as validation and database access, you choose yourself.

### A first app

Install it with `npm install express`. This is a complete server with version 5, the current major version:

```javascript
import express from "express";

const app = express();
app.use(express.json());

const orders = new Map([[1, { id: 1, item: "lamp" }]]);

app.get("/orders", (req, res) => {
  res.json([...orders.values()]);
});

app.get("/orders/:id", (req, res) => {
  const order = orders.get(Number(req.params.id));
  if (!order) return res.status(404).json({ error: "Order not found" });
  res.json(order);
});

app.post("/orders", (req, res) => {
  const order = { id: orders.size + 1, item: req.body.item };
  orders.set(order.id, order);
  res.status(201).location(`/orders/${order.id}`).json(order);
});

app.listen(3000, (error) => {
  if (error) throw error;
  console.log("listening on 3000");
});
```

- `express()` creates the app. The app is itself a request handler, so `http.createServer(app)` works too, and `app.listen` does exactly that for you.
- `app.get(path, handler)` registers a route for `GET`. There are `post`, `put`, `patch`, `delete`, and `all` for every method.
- `app.use(express.json())` reads JSON bodies and puts the result in `req.body`. Without it, `req.body` is `undefined`.
- The parameter of the `listen` callback is an Express 5 feature. It receives errors such as a port that is in use.

### The request and the response

| You write | You get |
|---|---|
| `req.params.id` | the value of `:id` in the path, always text |
| `req.query.page` | a value from the query string, text, a list, or missing |
| `req.body` | the parsed body, if a parser ran and the type matched |
| `req.get("authorization")` | a header, in any case of letters |
| `req.method`, `req.path` | the method and the path without the query |
| `req.ip` | the address of the client, see the note on proxies |

| You write | What it does |
|---|---|
| `res.json(value)` | sends JSON with the right content type |
| `res.status(404)` | sets the status and returns `res`, so you can go on |
| `res.sendStatus(204)` | sends only a status |
| `res.redirect(303, "/orders")` | sends the client to another address |
| `res.set("cache-control", "no-store")` | sets a header |
| `res.sendFile(name, { root })` | sends a file from a folder |
| `res.cookie(name, value, options)` | sets a cookie |

`req` and `res` are still the objects of `node:http` with additions. Everything from the last chapters applies: `res` is a writable stream, and a response must be sent exactly once. That is why the 404 line has a `return`.

> Behind a proxy, `req.ip` is the address of the proxy. `app.set("trust proxy", 1)` makes Express read the address from the header of the one proxy in front. Set the real number of proxies and not `true`, because then a client could invent its address.

### Paths

Paths are matched in the order of registration. The syntax has a few forms:

- `/orders/:id` matches one piece.
- `/files/*path` matches the rest. In Express 5 the star needs a name, and `req.params.path` is a list of the pieces.
- `/orders{/:id}` has an optional part. This is also version 5 syntax. In version 4 it was `/orders/:id?`.

When several handlers fit, the first one runs. It can end the response or pass on with `next()`. If nothing matches, Express sends a 404 page of its own. An API should send JSON instead, with one last function:

```javascript
app.use((req, res) => {
  res.status(404).json({ error: `No route for ${req.method} ${req.path}` });
});
```

It has no path, so it fits every request that reached it. It must stand after all routes.

### Static files

`app.use("/assets", express.static("public"))` serves the folder `public`. A request for `/assets/app.css` returns `public/app.css`, with content type, caching headers and protection against `../`. The folder name is relative to the working directory, so use a path based on `import.meta.dirname`.

### Express or something else

Interviewers like to hear that you know alternatives. **Fastify** describes inputs and outputs with schemas and is faster at routing and JSON. **NestJS** adds a fixed structure with classes and dependency injection, on top of Express or Fastify. For three routes, plain `node:http` may be enough. In most APIs the database takes far more time than the framework, so choose by the needs of the team and not by request numbers.

### Exercise

In this app, `GET /orders/stats` answers "Order not found". Why? Name the smallest correction.

```javascript
app.get("/orders/:id", showOrder);
app.get("/orders/stats", showStats);
```

### Solution

Express tests routes from top to bottom, and `stats` fits `:id`. So `showOrder` looks for an order with the id `stats`. Swap the two lines, so that the fixed path comes first.

### Key points

- An Express app is a request handler with a router and helpers, on top of `node:http`.
- `req.params` and `req.query` contain text from the client, and `req.body` is `undefined` until a parser has run.
- Routes are tried in the order of registration, so fixed paths come before parameters.
- Put a function without a path at the end to answer unknown addresses with a JSON 404.

### Questions

Question: What does Express add to the http module of Node.js?
Answer: A router for methods and paths with parameters, a chain of middleware functions for shared work, and helper methods such as res.json and res.status. The request and response are still the objects of node:http.

Question: req.body is undefined in a POST handler. What are the possible reasons?
Answer: No body parser such as express.json is registered, or it is registered after the route. Or the client did not send the header content-type: application/json, so the JSON parser skipped the body.

Question: Why should trust proxy not simply be set to true?
Answer: Express would then believe the whole X-Forwarded-For header, and a client can write any address into it. Set the number or the addresses of the proxies that you really have.

## How middleware works
Most routes need the same work before their own: write a log line, read the body, check the sign-in. Copying it into each handler would be a source of mistakes. **Middleware** is a function that stands between the arrival of a request and its handler, and Express is little more than a list of such functions.

### The chain

A middleware receives the request, the response and a function `next`. It has three choices:

- do something and call `next()`, so that the following function runs,
- send a response, which ends the chain,
- call `next(error)`, which jumps to the error handling.

You understand this best if you build it. This program is a small Express without HTTP. A request is only an object, and the response is a list of lines.

```javascript
function createApp() {
  const layers = [];
  const app = (req, res) => {
    let index = 0;
    const next = (error) => {
      const layer = layers[index++];
      if (!layer) return res.log.push(error ? "500 unhandled" : "404");
      if (!req.path.startsWith(layer.path)) return next(error);
      const isErrorHandler = layer.fn.length === 4;
      if (Boolean(error) !== isErrorHandler) return next(error);
      try {
        if (error) layer.fn(error, req, res, next);
        else layer.fn(req, res, next);
      } catch (thrown) {
        next(thrown);
      }
    };
    next();
  };
  app.use = (path, fn) => layers.push({ path, fn });
  return app;
}

const app = createApp();
app.use("/", (req, res, next) => {
  res.log.push("log");
  next();
  res.log.push("log after");
});
app.use("/admin", (req, res, next) => {
  if (!req.user) return res.log.push("401");
  next();
});
app.use("/admin", (req, res) => res.log.push(`hello ${req.user}`));
app.use("/crash", () => { throw new Error("oops"); });
app.use("/", (error, req, res, next) => res.log.push(`500 ${error.message}`));

for (const req of [{ path: "/admin" }, { path: "/admin", user: "Ana" },
  { path: "/crash" }, { path: "/other" }]) {
  const res = { log: [] };
  app(req, res);
  console.log(req.path, res.log.join(", "));
}
```

Output:
```text
/admin log, 401, log after
/admin log, hello Ana, log after
/crash log, 500 oops, log after
/other log, 404, log after
```

The heart is `next`. It takes the next entry of the list and either runs it or skips it. Everything that surprises people about middleware can be read from this code:

- **Order is everything.** A function sees only requests that the functions before it passed on. A body parser registered after a route does nothing for that route.
- **`next()` returns.** The code after it still runs, when the rest of the chain has returned. In real apps the later handlers are usually asynchronous, so do not rely on the response being finished at this point.
- **Error handlers are recognized by their four parameters.** Leave out `next`, and Express treats the function as normal middleware. You must write all four, even if you do not use the last.

### Using middleware in Express

```javascript
app.use(requestLog);                        // every request
app.use("/api", express.json());            // paths below /api
app.get("/me", requireUser, showProfile);   // one route
app.delete("/users/:id", requireUser, requireRole("admin"), removeUser);
```

A function such as `requireRole("admin")` is a **middleware factory**. It takes settings and returns the real middleware.

```javascript
const requireRole = (role) => (req, res, next) => {
  if (req.user?.role !== role) {
    return res.status(403).json({ error: "Not allowed" });
  }
  next();
};
```

A middleware often adds something to `req` for the ones after it, such as `req.user`. With TypeScript, or in large teams, prefer `res.locals`, an object that is meant for such data.

### Work after the response

To measure how long a request takes, you need the moment when the response is done. The response is a stream, so listen to its event `finish`.

```javascript
function requestLog(req, res, next) {
  const start = performance.now();
  res.on("finish", () => {
    const ms = Math.round(performance.now() - start);
    console.log(req.method, req.originalUrl, res.statusCode, `${ms}ms`);
  });
  next();
}
```

`finish` means that the response was handed over to the system. If the client disconnects earlier, only `close` comes. Use `originalUrl` in logs, because inside a router `req.url` has lost its first part.

### Packages you will meet

| Package | Work |
|---|---|
| `helmet` | sets security headers |
| `cors` | answers which other origins may read the responses |
| `compression` | compresses responses with gzip or brotli |
| `express-session` | sessions with a cookie |
| `express-rate-limit` | limits requests per client |
| `multer` | receives uploaded files |

Before a browser sends certain requests to another origin, such as a `PUT` or a `POST` with JSON, it asks for permission with an `OPTIONS` request. This is the **preflight**. The `cors` middleware answers it, so it must stand before the sign-in check, because a preflight carries no cookies and no token.

### A sensible order

1. Request id and logging, so that everything after them is logged.
2. Security headers, such as those from the package `helmet`, and rules for other origins, called CORS.
3. Body parsers with a size limit.
4. Sign-in: who is this?
5. Routes, each with its own checks.
6. The JSON 404.
7. The error handler.

### Exercise

Write a middleware factory `limitRate({ max, windowMs, now })` that lets each `req.ip` make `max` requests in a period and answers further ones with 429. `now` is a function that returns the time, so that a test can control it.

### Solution

```javascript
function limitRate({ max, windowMs, now = Date.now }) {
  const counters = new Map();
  return (req, res, next) => {
    const time = now();
    let counter = counters.get(req.ip);
    if (!counter || time >= counter.resetAt) {
      counter = { count: 0, resetAt: time + windowMs };
      counters.set(req.ip, counter);
    }
    counter.count += 1;
    if (counter.count > max) return res.sendStatus(429);
    next();
  };
}

let time = 0;
const limit = limitRate({ max: 2, windowMs: 1000, now: () => time });
const call = (ip) => {
  let result;
  limit({ ip }, { sendStatus: (code) => (result = code) }, () => (result = "ok"));
  return result;
};
console.log(call("a"), call("a"), call("a"), call("b"));
time = 1000;
console.log(call("a"));
```

Output:
```text
ok ok 429 ok
ok
```

The map grows with every new address, so a real version removes old entries. With several server processes, each would count alone. Then the counters belong in a shared store, such as Redis.

### Key points

- Middleware is a list of functions with `req`, `res` and `next`, run in the order of registration.
- Each one must send a response or call `next`, or the request hangs.
- `next(error)` skips to the next function with four parameters.
- Use the `finish` event of `res` for work after the response.

### Questions

Question: What is middleware in Express?
Answer: A function with the request, the response and next. It runs before the final handler and can change the request, end the response, or pass control on with next. Logging, body parsing and sign-in checks are typical uses.

Question: How does Express know that a function is an error handler?
Answer: By the number of its parameters. A function with exactly four, error, req, res and next, is called only for errors. With three parameters it is treated as normal middleware.

Question: A request hangs forever after you added a middleware. What is the first thing to check?
Answer: Whether every path in it either sends a response or calls next. A missing next in one branch, or in a callback that never runs, leaves the request without an answer.

Question: How do you log the status code of each response?
Answer: Register a middleware at the start that listens to the finish event of res and reads res.statusCode there. At the time the middleware itself runs, the status is not known yet.

## Structuring an Express project
All routes in one file are fine for a demo. After fifty routes nobody finds anything, and business rules, SQL and HTTP are mixed so that no part can be tested alone. A clear structure costs one afternoon and saves weeks.

### Routers

A `Router` is a small app with its own routes and middleware. You attach it below a path.

```javascript
// src/orders/orders.routes.js
import { Router } from "express";

export function ordersRoutes({ orders, requireUser }) {
  const router = Router();
  router.use(requireUser);

  router.get("/", async (req, res) => {
    res.json(await orders.listFor(req.user.id));
  });

  router.post("/:id/cancel", async (req, res) => {
    res.json(await orders.cancel(req.params.id, req.user));
  });
  return router;
}

// src/app.js
app.use("/api/orders", ordersRoutes({ orders, requireUser }));
```

Inside the router, paths are relative, so `/:id/cancel` means `/api/orders/:id/cancel`. To read a parameter that belongs to the path of the parent, create the router with `Router({ mergeParams: true })`.

### Three layers

Give each kind of work its own place.

| Layer | Knows about | Does not know about |
|---|---|---|
| **route** (or controller) | HTTP: params, status codes, JSON | SQL, business rules |
| **service** | the rules of the business | HTTP and SQL |
| **repository** | the database | HTTP and rules |

A route reads the input, calls one service method, and turns the result into a response. The service decides. The repository stores and loads. The benefit is clear in the service, which can be run without a server and without a database:

```javascript
class RuleError extends Error {}

class OrderService {
  constructor({ orders, mailer, now }) {
    Object.assign(this, { orders, mailer, now });
  }
  async cancel(id, user) {
    const order = await this.orders.findById(id);
    if (!order || order.userId !== user.id) throw new RuleError("not found");
    if (order.status !== "open") throw new RuleError(`already ${order.status}`);
    const cancelled = { ...order, status: "cancelled", endedAt: this.now() };
    await this.orders.save(cancelled);
    await this.mailer.send(user.email, `Order ${id} was cancelled`);
    return cancelled;
  }
}

const rows = new Map([["7", { id: "7", userId: 1, status: "open" }]]);
const mails = [];
const service = new OrderService({
  orders: {
    findById: async (id) => rows.get(id),
    save: async (order) => rows.set(order.id, order),
  },
  mailer: { send: async (to, text) => mails.push(`${to}: ${text}`) },
  now: () => "2026-05-04",
});

const ana = { id: 1, email: "ana@example.com" };
console.log(await service.cancel("7", ana));
await service.cancel("7", ana).catch((e) => console.log(e.message));
await service.cancel("7", { id: 2 }).catch((e) => console.log(e.message));
console.log(mails);
```

Output:
```text
{ id: '7', userId: 1, status: 'cancelled', endedAt: '2026-05-04' }
already cancelled
not found
[ 'ana@example.com: Order 7 was cancelled' ]
```

The service does not import a database or a mail package. It receives them in the constructor. This is **dependency injection**, and in JavaScript it needs no framework. A test passes simple objects, and the real program passes the real ones. Even the clock is passed in, so the result does not depend on the day.

Do not add a layer that only forwards calls. For a simple list, the route may call the repository directly.

### Folders by feature

Two ways of sorting files are common. By kind: `controllers/`, `services/`, `models/`. Or by feature:

```text
src/
  server.js          starts everything, listens, handles signals
  app.js             builds the Express app, does not listen
  config.js          reads and checks the environment
  orders/
    orders.routes.js
    orders.service.js
    orders.repository.js
    orders.test.js
  users/
  shared/
    errors.js
    logger.js
```

By feature is easier to live with when the project grows, because a change to orders touches one folder.

### Separate the app from the server

`app.js` exports a function `createApp(dependencies)` that builds the app and returns it. `server.js` creates the real database pool and logger, calls `createApp`, and listens. Tests call `createApp` with test objects and listen on port 0. If one file did both, importing it in a test would start a real server.

The file where the real objects are created and connected is called the **composition root**. When there is one such place, you can see in one screen what the program consists of.

### TypeScript in a Node.js project

Many teams write servers in TypeScript, because types show what a service expects and what a repository returns. There are two ways to run it.

- **Compile first.** `tsc` checks the types and writes JavaScript files into `dist`, and Node.js runs those. This is the usual way for production.
- **Run it directly.** Current versions of Node.js can start a `.ts` file. They remove the types and run the rest. They do **not** check them, so run `tsc --noEmit` in the build as well. Syntax that produces code, such as `enum`, does not work with this simple removal.

Install `@types/node` for the types of the standard library, set `"strict": true`, and write the file ending in imports. Interfaces are a good place for the borders between the layers: the service names an interface `OrderRepository`, and both the real class and the test object must fit it.

### Exercise

This handler mixes all layers. Name what belongs where.

```javascript
app.post("/coupons/:code/use", async (req, res) => {
  const { rows } = await pool.query(
    "SELECT * FROM coupons WHERE code = $1", [req.params.code]);
  if (!rows[0]) return res.status(404).json({ error: "Unknown coupon" });
  if (rows[0].uses >= rows[0].max_uses) {
    return res.status(409).json({ error: "Coupon is used up" });
  }
  await pool.query(
    "UPDATE coupons SET uses = uses + 1 WHERE code = $1", [req.params.code]);
  res.json({ discount: rows[0].discount });
});
```

### Solution

- The route keeps `req.params.code`, the call of `coupons.use(code)`, and the mapping of errors to 404 and 409.
- The service holds the rule that a coupon has a limited number of uses, and throws an error with a clear type.
- The repository holds both SQL statements.

While you move the code, you can see a bug. Two requests at the same moment both read `uses`, both find it low enough, and both update. The check belongs into the update: `UPDATE ... SET uses = uses + 1 WHERE code = $1 AND uses < max_uses RETURNING discount`. If no row comes back, the coupon is unknown or used up.

### Key points

- A `Router` groups routes with their shared middleware under one path.
- Routes know HTTP, services know rules, repositories know the database.
- Pass dependencies in, so that a service can be tested with plain objects.
- Build the app in one file and listen in another.

### Questions

Question: Why do you separate app.js from server.js?
Answer: app.js builds the app without opening a port, so tests can import it and run it on a free port or with test dependencies. server.js connects the real parts, listens and handles the shutdown.

Question: What belongs in a service and what in a route handler?
Answer: The handler reads the request, calls the service and builds the response with a status code. The service contains the business rules and knows nothing about HTTP, so it can be used from a job or a command line tool and tested without a server.

Question: How do you do dependency injection in Node.js without a framework?
Answer: Pass the dependencies as arguments to a function or constructor instead of importing them inside. One place at the start of the program creates the real objects and connects them. Tests pass simple replacements.

## Designing a REST API that clients like
Other programs will depend on your API for years. A name that you choose badly today is hard to change later. **REST** is a style for such interfaces: the address names a thing, and the HTTP method says what to do with it.

### Resources and methods

A **resource** is a thing that has an address. Use nouns in the plural, and leave the verb to the method.

| Request | Meaning | Usual success |
|---|---|---|
| `GET /orders` | list | 200 |
| `GET /orders/42` | one order | 200 |
| `POST /orders` | create, the server picks the id | 201 and `Location` |
| `PUT /orders/42` | replace completely | 200 or 204 |
| `PATCH /orders/42` | change some fields | 200 |
| `DELETE /orders/42` | remove | 204 |
| `GET /orders/42/items` | things that belong to an order | 200 |

A method is **safe** if it changes nothing, as with `GET`. It is **idempotent** if doing it twice has the same effect as doing it once. `GET`, `PUT` and `DELETE` are idempotent, and `POST` is not. This is not only theory: browsers, proxies and clients repeat idempotent requests after a lost connection. A `GET` that deletes something will sooner or later be called by a program that only wanted to look.

Some actions are no simple change of a field, such as cancelling an order with mails and refunds. `POST /orders/42/cancel` is clear and accepted, even if strict readers of REST would create a "cancellation" resource.

### Status codes for errors

| Code | Say it when |
|---|---|
| 400 | the request cannot be understood or has invalid values |
| 401 | the client is not signed in, or the token is not valid |
| 403 | the client is known but may not do this |
| 404 | there is no such resource, or you do not want to reveal it |
| 409 | the request conflicts with the present state |
| 422 | the format is right but the content is not, as some teams prefer over 400 |
| 429 | too many requests |
| 500 | the server has a bug |
| 503 | the server cannot answer now, try later |

Never send 200 with `{ "error": ... }` in the body. Clients, caches and monitoring look at the status.

Use one format for all errors, with a code for programs and a message for people:

```json
{
  "error": {
    "code": "coupon_used_up",
    "message": "This coupon has reached its limit.",
    "requestId": "b1946ac9"
  }
}
```

Clients test `code`, which must stay stable. You may improve `message` at any time. There is also a standard format, called problem details, with the content type `application/problem+json`.

### Lists

A list without a limit works with 50 rows in development and fails with 500,000 in production. So every list has pages, and a highest page size.

With **offset pagination**, `?page=3&size=20`, the database skips 40 rows and returns 20. It is simple, and users can jump to a page. But page 10,000 is slow, because the database must walk over all skipped rows. And if a new row appears at the top while a user reads, an entry moves to the next page and is seen twice.

With **cursor pagination**, the client sends back a mark for the last row it saw, and the server continues after it.

```javascript
const orders = [
  { id: 5, day: "05-03" }, { id: 4, day: "05-02" }, { id: 3, day: "05-02" },
  { id: 2, day: "05-02" }, { id: 1, day: "05-01" },
]; // newest first, id decides when the day is equal

const encode = (row) =>
  Buffer.from(JSON.stringify([row.day, row.id])).toString("base64url");
const decode = (cursor) =>
  JSON.parse(Buffer.from(cursor, "base64url").toString());

function listOrders({ cursor, size }) {
  let rows = orders;
  if (cursor) {
    const [day, id] = decode(cursor);
    rows = rows.filter((r) => r.day < day || (r.day === day && r.id < id));
  }
  const page = rows.slice(0, size);
  const more = rows.length > size;
  return { items: page, next: more ? encode(page.at(-1)) : null };
}

let cursor;
do {
  const { items, next } = listOrders({ cursor, size: 2 });
  console.log(items.map((order) => order.id));
  cursor = next;
} while (cursor);
```

Output:
```text
[ 5, 4 ]
[ 3, 2 ]
[ 1 ]
```

The sort needs a unique last column, here the id. With the day alone, orders of the same day could be lost between pages. In SQL the filter becomes `WHERE (day, id) < ($1, $2) ORDER BY day DESC, id DESC LIMIT 3`, where you ask for one row more to learn whether another page exists. The cursor is encoded to tell clients that they should not look inside, and it must be validated like any other input.

### Creating twice

A client sends `POST /orders`, and the connection breaks before the answer. Was the order created? If the client repeats the request, there may be two. The solution is an **idempotency key**: the client invents a random id and sends it in a header. The server stores the key with the result, in the same transaction as the order. If the key comes again, it returns the stored result.

### Changing without breaking

Adding an optional field or a new route is safe if clients ignore unknown fields. Removing or renaming a field, or making an optional input required, breaks them. For such changes, keep the old version alive for a while. The most visible way is a number in the path, `/v1/orders`. Announce the end of the old version, and watch the logs until nobody uses it.

Describe the API in an **OpenAPI** document. It is a file that lists the routes, inputs and outputs, and tools create documentation, clients and checks from it.

### Exercise

Improve these four routes: `GET /getUser?id=7`, `POST /users/7/delete`, `GET /orders/42/markPaid`, and `POST /search-orders` for a simple search by status.

### Solution

- `GET /users/7`. The path names the thing.
- `DELETE /users/7`. The method is the verb.
- `POST /orders/42/payments`, or `PATCH /orders/42`. A `GET` must not change data.
- `GET /orders?status=open`. A search that only reads is a `GET` with filters, so it can be cached and bookmarked. A `POST` is right only for a query too large for an address.

### Key points

- Paths name things in the plural, and methods say what happens to them.
- GET, PUT and DELETE are idempotent, and POST is not. An idempotency key makes a POST safe to repeat.
- Use real status codes and one error format with a stable code.
- Every list needs a limit. Cursor pagination stays fast and correct when data changes.
- Adding is safe. Removing and renaming need a new version.

### Questions

Question: What is the difference between PUT and PATCH?
Answer: PUT replaces the whole resource with the body, so fields that are missing are removed or reset, and it is idempotent. PATCH changes only the fields it names. Whether a PATCH is idempotent depends on the change.

Question: What is the difference between 401 and 403?
Answer: 401 means that the client is not authenticated: no token or an invalid one. 403 means that the server knows the client, but the client may not do this. Signing in again helps only in the first case.

Question: Offset or cursor pagination, and why?
Answer: Offset is simple and allows jumping to a page, but it gets slow for late pages and shows duplicates or gaps when rows are added. A cursor continues after the last seen row with an index, so it is fast at any depth and stable. I use cursors for large or changing lists.

Question: A mobile client sometimes creates the same order twice. How do you fix it?
Answer: The client repeats a POST after a lost answer. Let it send an idempotency key, and store the key with a unique constraint in the same transaction as the order. When the same key arrives again, return the first result instead of creating a second order.

## Validating input with a schema
Every value from a client can be missing, of the wrong type, too long, or chosen to hurt you. If you check nothing, the error appears somewhere deep in your code, or in the database, or never. **Validate at the border**: check the input once, at the start of the handler, and let the rest of the code rely on it.

### What a check must cover

- **Presence and type.** Is `quantity` there, and is it a number?
- **Range and length.** Is it a whole number between 1 and 100? Is the name at most 80 characters long?
- **Format.** Does the email look like one? Is the date a real date?
- **Unknown fields.** Remove them or refuse the request.
- **Rules between fields.** Is the end after the start?

Rules that need the database, such as "this product exists", belong in the service. They can change between the check and the use, so constraints in the database must back them up.

### Schemas

Writing this with `if` lines for thirty routes is dull and leads to gaps. A **schema** describes the valid shape as data, and a function compares the input with it. This small library shows the idea.

```javascript
const fail = (message) => ({ ok: false, message });
const pass = (value) => ({ ok: true, value });

const text = ({ min = 1, max }) => (value) => {
  if (typeof value !== "string") return fail("must be text");
  const trimmed = value.trim();
  if (trimmed.length < min) return fail(`needs at least ${min} characters`);
  if (trimmed.length > max) return fail(`has more than ${max} characters`);
  return pass(trimmed);
};
const integer = ({ min, max }) => (value) =>
  Number.isInteger(value) && value >= min && value <= max
    ? pass(value)
    : fail(`must be a whole number from ${min} to ${max}`);
const optional = (check, fallback) => (value) =>
  value === undefined ? pass(fallback) : check(value);

function validate(shape, input) {
  const errors = {};
  const value = {};
  const source = Object(input);
  for (const [name, check] of Object.entries(shape)) {
    const result = check(source[name]);
    if (result.ok) value[name] = result.value;
    else errors[name] = result.message;
  }
  return Object.keys(errors).length ? { errors } : { value };
}

const newOrder = {
  item: text({ max: 40 }),
  quantity: integer({ min: 1, max: 100 }),
  note: optional(text({ max: 200 }), ""),
};
console.log(validate(newOrder, { item: " lamp ", quantity: 2, role: "admin" }));
console.log(validate(newOrder, { item: 5, quantity: "2" }));
console.log(validate(newOrder, null));
```

Output:
```text
{ value: { item: 'lamp', quantity: 2, note: '' } }
{
  errors: {
    item: 'must be text',
    quantity: 'must be a whole number from 1 to 100'
  }
}
{
  errors: {
    item: 'must be text',
    quantity: 'must be a whole number from 1 to 100'
  }
}
```

Three design points are worth copying. All errors are collected, so a user corrects a form once and not field by field. The result is a **new object** with only the known fields, so `role` disappeared. And the checked value may be cleaned, here with `trim` and the default for `note`.

### With a package

In projects, use a tested package. With `zod`, the same schema looks like this:

```javascript
import { z } from "zod";

const NewOrder = z.object({
  item: z.string().trim().min(1).max(40),
  quantity: z.number().int().min(1).max(100),
  note: z.string().max(200).default(""),
});

const validateBody = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.body);
  if (!result.success) {
    return res.status(400).json({ error: "invalid", issues: result.error.issues });
  }
  req.body = result.data;
  next();
};

app.post("/orders", validateBody(NewOrder), createOrder);
```

In TypeScript, `z.infer<typeof NewOrder>` gives you the type, so the check and the type cannot differ. Remember that TypeScript types alone check nothing here. They are gone when the program runs, and the client does not know them. Other packages, such as `ajv`, work with **JSON Schema**, a standard format that OpenAPI uses as well.

### Mass assignment

This line is short and dangerous:

```javascript
await users.update(req.user.id, req.body);
```

A user can add `"role": "admin"` or `"balance": 99999` to the body, and the database stores it. The attack is called **mass assignment**. Always build the update from named fields, or from the result of a schema that lists them.

### Where the check stands

A check in the browser helps the user, because the answer comes at once. It protects nothing, since requests can be sent without your page. So the server always checks again.

On the server, think of the border as every place where data enters and not only of HTTP bodies: path and query, headers, messages from a queue, files, answers of other services, and environment variables. The answer of a partner's API can change without a warning, and a schema tells you on the first day and at the right place.

Do not reject more than you must. Names contain apostrophes, spaces and letters of all alphabets, and phone numbers have many forms. A rule such as "only a to z" protects nothing and locks out real people.

### Queries and text

Values from the query are strings, so a schema for them must convert: `z.coerce.number()`. In addition, `?tag=a&tag=b` gives a list where you expect a text, and `req.query.tag.toUpperCase()` then throws. A schema catches this too.

Validation does not make text safe for every use. A comment with `<script>` can be perfectly valid text. Protect the place where it is **used**: escape it when you write HTML, and use parameters when you write SQL.

### Exercise

Extend the small library with `email()` and with a rule for the whole object: in a booking `{ start, end }` with dates as `"2026-05-04"`, the end must be after the start.

### Solution

```javascript
const DAY = /^\d{4}-\d{2}-\d{2}$/;
function isDay(value) {
  if (typeof value !== "string" || !DAY.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) &&
    date.toISOString().startsWith(value);
}
const isEmail = (value) =>
  typeof value === "string" && value.length <= 254 &&
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

function checkBooking({ start, end }) {
  if (!isDay(start) || !isDay(end)) return "start and end must be real days";
  if (end <= start) return "end must be after start";
  return "ok";
}

console.log(isEmail("ana@example.com"), isEmail("ana@home"));
console.log(checkBooking({ start: "2026-05-04", end: "2026-05-06" }));
console.log(checkBooking({ start: "2026-05-04", end: "2026-05-04" }));
console.log(checkBooking({ start: "2026-02-30", end: "2026-05-04" }));
```

Output:
```text
true false
ok
end must be after start
start and end must be real days
```

The pattern alone accepts February 30. The date object turns such a day into March 2 or fails, so comparing its text with the input finds it. For emails, a simple pattern is enough. The only real proof is a message that the user has answered.

### Key points

- Validate all input once, at the border, and pass on only the checked result.
- Check type, range, length and format, and remove unknown fields.
- Never write `req.body` directly to the database, because of mass assignment.
- TypeScript types do not exist at runtime. Use a schema.
- Escape at the place of use. Valid text can still be dangerous in HTML or SQL.

### Questions

Question: Why is TypeScript not enough to validate a request body?
Answer: Types are removed when the code is compiled, so nothing is checked when the program runs. A client can send any JSON. A runtime schema checks the real value, and libraries can derive the type from it.

Question: What is mass assignment?
Answer: The server copies all fields of a request into a record, so a user can set fields that they should not, such as a role. Pick only the allowed fields, by hand or with a schema that drops unknown ones.

Question: Where do you check that an email address is not used yet?
Answer: Not in the schema, because it needs the database. A unique constraint on the column is the real protection, since two requests can come at the same moment. The service catches the constraint error and answers with 409.

Question: Which HTTP status do you return for invalid input, and what is in the body?
Answer: 400, or 422 in teams that separate the two. The body lists all fields with a problem, each with a code or message, so that the client can show them together.

## Errors from the throw to the response
A missing order, a wrong password, a lost database connection and a typing mistake in the code are all "errors", but they need different reactions. A good server tells the client what the client can use, tells the log everything, and keeps running when that is safe.

### Two kinds of errors

- **Expected errors** belong to normal operation: the user asked for something that does not exist, or a service timed out. Handle them, answer with a fitting status, and go on.
- **Bugs** are mistakes in the code: reading a property of `undefined`, a wrong argument. You cannot handle them in a sensible way while running. Report 500, log the details, and correct the code.

Give expected errors their own classes, so that the code that catches them can tell them apart.

```javascript
class AppError extends Error {
  constructor(message, { status, code, cause } = {}) {
    super(message, { cause });
    this.name = new.target.name;
    this.status = status;
    this.code = code;
  }
}
class NotFoundError extends AppError {
  constructor(what) {
    super(`${what} not found`, { status: 404, code: "not_found" });
  }
}

function toResponse(error, requestId) {
  if (error instanceof AppError && error.status < 500) {
    const { code, message, status } = error;
    return { status, body: { error: { code, message, requestId } } };
  }
  const safe = { code: "internal", message: "Something went wrong", requestId };
  return { status: 500, body: { error: safe } };
}

console.log(toResponse(new NotFoundError("Order"), "r1"));
console.log(toResponse(new Error("connect to 10.0.0.5:5432 failed"), "r2"));
```

Output:
```text
{
  status: 404,
  body: {
    error: { code: 'not_found', message: 'Order not found', requestId: 'r1' }
  }
}
{
  status: 500,
  body: {
    error: {
      code: 'internal',
      message: 'Something went wrong',
      requestId: 'r2'
    }
  }
}
```

Only errors that you created on purpose show their message. For all others the client gets a neutral text, because the message of an unknown error can contain SQL, file paths or secrets. The request id connects the two worlds: the user reads it to support, and support finds the full error in the log.

If a service throws HTTP status codes, it knows about HTTP again. Some teams accept that because it is short. Others throw errors without a status and map them in the route layer.

### The error handler in Express

```javascript
app.use((error, req, res, next) => {
  const { status, body } = toResponse(error, req.id);
  if (status >= 500) req.log.error({ err: error }, "request failed");
  if (res.headersSent) return next(error);
  res.status(status).json(body);
});
```

Register it after all routes. If the headers were sent already, for example in the middle of a stream, you cannot change the status any more. `next(error)` then lets Express close the connection.

### Which errors arrive there

| Where the error happens | Express 5 | Express 4 |
|---|---|---|
| thrown in a normal handler | arrives | arrives |
| rejected promise of an `async` handler | arrives | **does not arrive**, the request hangs |
| thrown in a callback or timer | does not arrive | does not arrive |
| `error` event of a stream or emitter | does not arrive | does not arrive |

The second row is the best known difference between the versions. In Express 4, wrap async handlers in a helper that calls `.catch(next)`. The last two rows are true in every version, because that code runs later, outside the handler. Use the promise versions of functions and `await` them, so that the error stays inside the handler.

A promise that you start but do not `await` is outside too:

```javascript
app.post("/orders", async (req, res) => {
  const order = await orders.create(req.body);
  sendMail(order).catch((error) => req.log.error({ err: error }, "mail failed"));
  res.status(201).json(order);
});
```

The user should not wait for the mail, so there is no `await`. But then the `catch` is a duty. Without it, a failed mail becomes an unhandled rejection.

### The last line of defense

An exception that nobody catches, or a rejected promise that nobody handles, ends the process with code 1 by default. That is the right behavior. After an unknown error, a connection may be left in a transaction or a lock may be held, and the state cannot be trusted.

```javascript
process.on("uncaughtException", (error, origin) => {
  logger.fatal({ err: error, origin }, "crash");
  process.exitCode = 1;
  shutdown();
});
```

Unhandled rejections arrive here too, if you have no separate listener for them. Use the handler to log and to stop in an orderly way, never to go on as if nothing had happened. A process manager or a platform such as Kubernetes starts a new process.

### Adding context

A message such as "connect ECONNREFUSED" does not say what the program was doing. When you catch an error to add information, keep the first one as the `cause`:

```javascript
try {
  await payments.charge(order);
} catch (error) {
  throw new AppError(`Charging order ${order.id} failed`, {
    status: 502, code: "payment_failed", cause: error,
  });
}
```

Do not log at every level and throw again. The same error would appear five times. Log it once, at the place where it is finally handled.

### Exercise

Write `asyncHandler(fn)` for Express 4: it returns a handler that passes both thrown errors and rejected promises to `next`. Test it without Express.

### Solution

```javascript
const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve()
    .then(() => fn(req, res, next))
    .catch(next);

const show = (label) => (error) => console.log(label, error?.message);
await asyncHandler(async () => {
  throw new Error("rejected");
})({}, {}, show("async:"));
await asyncHandler(() => {
  throw new Error("thrown");
})({}, {}, show("sync:"));
```

Output:
```text
async: rejected
sync: thrown
```

Calling `fn` inside `then` turns a normal throw into a rejection as well, so one `catch` serves both. The cost is that `fn` starts one microtask later, which does not matter here.

### Key points

- Expected errors get a class, a status and a code. Bugs give 500 and a full log entry.
- Never send the message or stack of an unknown error to the client. Send a request id.
- Express 5 passes rejected async handlers to the error handler, and Express 4 does not.
- Errors in callbacks, timers, events and promises without `await` need their own handling.
- After an uncaught exception, log, shut down and restart.

### Questions

Question: How do you handle errors in an Express application?
Answer: Handlers throw or reject, and one error handler with four parameters at the end turns the error into a response. Known errors have their own classes with a status and a code. Unknown errors are logged in full, and the client gets only a neutral 500 with a request id.

Question: Why should a process exit after an uncaught exception?
Answer: The error happened at an unexpected place, so the state may be damaged: open transactions, locks or half-changed data. Going on can produce wrong results. It is safer to log, finish what is running and let a manager start a fresh process.

Question: What happens to a rejected promise in an async handler in Express 4 and in Express 5?
Answer: Express 5 passes the error to the error handler. Express 4 ignores the returned promise, so the client gets no answer, and the process sees an unhandled rejection, which ends it by default. In version 4 you need try and catch or a wrapper that calls next.

Question: Why use the cause option when you throw a new error?
Answer: The new error adds what the program was doing, and cause keeps the original error with its stack. The log then shows both, so you do not lose the real reason.
