---
title: Running Node.js in production
level: advanced
---

## Configuration, logging and request context
In development you see every error in your terminal. In production, a stranger reports that "it did not work around noon", and the program runs on a machine that you never touch. Two things decide whether you find the reason: settings that are checked, and logs that can be searched.

### Settings: read once, check, freeze

If the code reads `process.env.PAYMENT_KEY` deep inside a function, a missing value is noticed when the first customer pays. Read all settings in one module, check them at the start, and refuse to start if something is wrong. This is called **failing fast**.

```javascript
function loadConfig(env) {
  const problems = [];
  const need = (name) => {
    if (!env[name]) problems.push(`${name} is missing`);
    return env[name];
  };
  const number = (name, fallback) => {
    const value = Number(env[name] ?? fallback);
    if (!Number.isInteger(value)) problems.push(`${name} must be a number`);
    return value;
  };
  const config = Object.freeze({
    port: number("PORT", 3000),
    databaseUrl: need("DATABASE_URL"),
    paymentKey: need("PAYMENT_KEY"),
    production: env.NODE_ENV === "production",
  });
  if (problems.length) throw new Error(`Bad settings: ${problems.join(", ")}`);
  return config;
}

try {
  loadConfig({ PORT: "abc", DATABASE_URL: "postgres://db/shop" });
} catch (error) {
  console.log(error.message);
}
const good = { DATABASE_URL: "postgres://db/shop", PAYMENT_KEY: "example" };
console.log(loadConfig(good).port);
```

Output:
```text
Bad settings: PORT must be a number, PAYMENT_KEY is missing
3000
```

All problems are reported at once. The rest of the program imports the finished object and never touches `process.env`.

`NODE_ENV=production` is a convention. Express then caches views and does not send stack traces, and many packages skip their development checks. Do not use it to say **which** environment this is. A test system should also run with `production`, so that it behaves the same. Use a separate variable for the name of the environment.

Secrets come from the environment or from a secret manager of the platform. If a secret was ever committed, replace it. Deleting the line is not enough, because the history keeps it.

### Logs for machines

Write logs as **structured** lines: one JSON object per line. Then you can ask for "all errors of order 42 in the last hour".

```javascript
const LEVELS = { debug: 20, info: 30, warn: 40, error: 50 };
const SECRET = new Set(["password", "token", "authorization"]);

function createLogger({ level = "info", base = {}, write = console.log } = {}) {
  const hide = (key, value) => (SECRET.has(key) ? "[hidden]" : value);
  const logger = {
    child: (more) => createLogger({ level, base: { ...base, ...more }, write }),
  };
  for (const [name, number] of Object.entries(LEVELS)) {
    logger[name] = (fields, message) => {
      if (number < LEVELS[level]) return;
      write(JSON.stringify({ level: name, ...base, ...fields, message }, hide));
    };
  }
  return logger;
}

const logger = createLogger({ base: { service: "shop" } });
logger.debug({}, "not shown");
logger.child({ requestId: "r1" }).info({ orderId: 42 }, "order stored");
logger.warn({ user: "ana", password: "x" }, "sign-in failed");
```

Output:
```text
{"level":"info","service":"shop","requestId":"r1","orderId":42,"message":"order stored"}
{"level":"warn","service":"shop","user":"ana","password":"[hidden]","message":"sign-in failed"}
```

- The **level** says how important a line is. Production normally logs from `info` up.
- A **child logger** adds fields to every line, such as the request id.
- **Redaction** hides secrets. Never log passwords, tokens, card data or whole request bodies.

In projects, use a package such as `pino`, which adds time stamps, is very fast and handles error objects. Note that `JSON.stringify(new Error("x"))` gives `{}`, because the fields of an error are not enumerable. Loggers have a special treatment for it, in `pino` under the key `err`.

Write to the standard output and let the platform collect it. A program that manages its own log files fills the disk of a container that will be deleted anyway.

### Knowing the request everywhere

A log line deep in a repository should carry the request id. Passing the logger through ten functions is tiresome. `AsyncLocalStorage` solves it: it keeps a value for everything that happens as part of one asynchronous task, across `await`, timers and callbacks.

```javascript
import { AsyncLocalStorage } from "node:async_hooks";
import { setTimeout as sleep } from "node:timers/promises";

const context = new AsyncLocalStorage();
const log = (text) => console.log(context.getStore()?.requestId ?? "-", text);

async function loadOrder(ms) {
  await sleep(ms);
  log("order loaded");
}

const handle = (requestId, ms) =>
  context.run({ requestId }, async () => {
    log("started");
    await loadOrder(ms);
  });

await Promise.all([handle("r1", 30), handle("r2", 5)]);
log("outside");
```

Output:
```text
r1 started
r2 started
r2 order loaded
r1 order loaded
- outside
```

Two requests ran at the same time, and each saw its own value. A global variable would have been overwritten by the second one. In Express, one early middleware calls `context.run({ requestId }, next)`. Take the id from the header `x-request-id` if your proxy sets it, or create one, send it back in the response, and pass it on when you call other services.

Use this for technical data such as ids and loggers. Do not hide business input in it, because then nobody sees what a function depends on.

### Metrics and traces

Logs tell what happened in one case. **Metrics** are numbers over time: requests per second, the share of errors, the duration, the event loop delay, the memory. They are cheap and good for alarms. For durations look at **percentiles**. A p99 of 2 seconds means that one request of a hundred takes at least that long. An average hides this.

A **trace** follows one request through several services and shows how long each step took. The common standard for all three is OpenTelemetry, and its packages for Node.js record HTTP and database calls without changes to your code.

### Exercise

A log is full of lines such as `Error: failed` and `user logged in`. Rewrite both ideas so that they help in an incident. Say which fields you add.

### Solution

- `{"level":"error","requestId":"r9","route":"POST /orders","orderId":42,"err":{...},"message":"charging the order failed"}`. It says what was attempted, for which object, and holds the original error with its stack.
- `{"level":"info","requestId":"r10","userId":7,"message":"signed in"}`. The id is enough. An email address is personal data and should not spread through the logs.

### Key points

- Read and check all settings at the start, and stop if one is wrong.
- Log one JSON object per line, with a level, a request id and the ids of the objects.
- Never log secrets or whole bodies.
- `AsyncLocalStorage` carries the request id across `await` without parameters.
- Use percentiles for durations, because averages hide slow requests.

### Questions

Question: Why should an application check its configuration when it starts?
Answer: A missing or wrong value then stops the deployment at once, while the old version still runs. Without the check, the error appears later, when the first user reaches the code that needs the value.

Question: What is AsyncLocalStorage used for?
Answer: It stores a value for one asynchronous flow, such as one request. Code in deep functions can read it after any number of awaits without receiving it as a parameter. Typical content is a request id, a logger or trace data.

Question: Why log JSON instead of sentences?
Answer: Programs can filter and count by fields, such as all errors of one route or one order. Free text needs a fragile search. For reading in development, a small formatter makes the JSON pretty.

Question: What does NODE_ENV=production change?
Answer: Node.js itself does almost nothing with it, but libraries do. Express hides stack traces and caches templates, and others skip development checks. It should be set on every deployed system, also on the test system.

## Securing a Node.js service
Attackers do not look at your features. They look for the one input that nobody checked. You already know protection against SQL injection, weak passwords, path traversal and command injection. This lesson adds the attacks that are typical for JavaScript servers, and puts everything into one list.

### Prototype pollution

Many programs merge objects from a request into settings or defaults. A JSON body may contain a key named `__proto__`. If a merge function follows this key, it changes `Object.prototype`, and with it **every** object in the process.

```javascript
function merge(target, source) {
  for (const key of Object.keys(source)) {
    if (source[key] && typeof source[key] === "object") {
      target[key] = merge(target[key] ?? {}, source[key]);
    } else {
      target[key] = source[key];
    }
  }
  return target;
}

const body = JSON.parse('{"theme":"dark","__proto__":{"isAdmin":true}}');
merge({}, body);
const visitor = { name: "guest" };
console.log(visitor.isAdmin);
delete Object.prototype.isAdmin;

const BLOCKED = new Set(["__proto__", "constructor", "prototype"]);
const clean = JSON.parse(JSON.stringify(body), (key, value) =>
  BLOCKED.has(key) ? undefined : value);
merge({}, clean);
console.log(visitor.isAdmin, clean);
```

Output:
```text
true
undefined { theme: 'dark' }
```

A guest had become an administrator, although nobody touched the object `visitor`. The best protection is a schema that lets only known fields through. In addition, use a `Map` or `Object.create(null)` for tables whose keys come from users, test with `Object.hasOwn`, and keep packages that merge objects up to date.

### Making your server send requests

A feature such as "enter the address of your picture, and we load it" lets a user choose where **your server** connects to. The user enters `http://localhost:9200` or the internal address of the cloud platform and reads things that are not reachable from outside. This is **SSRF**, server-side request forgery.

```javascript
import { BlockList, isIP } from "node:net";

const internal = new BlockList();
internal.addSubnet("10.0.0.0", 8);
internal.addSubnet("127.0.0.0", 8);
internal.addSubnet("169.254.0.0", 16);
internal.addSubnet("172.16.0.0", 12);
internal.addSubnet("192.168.0.0", 16);
internal.addSubnet("0.0.0.0", 8);

function mayConnect(address) {
  return isIP(address) === 4 && !internal.check(address);
}

for (const address of ["203.0.113.7", "169.254.169.254", "10.1.2.3"]) {
  console.log(address, mayConnect(address));
}
```

Output:
```text
203.0.113.7 true
169.254.169.254 false
10.1.2.3 false
```

The check must be made on the **address after the name lookup**, because any name can point to `10.1.2.3`. It must also apply to the connection that is really opened, and again after each redirect. The safest rule is a fixed list of allowed hosts. If users must be free to enter any address, send these requests from a separate network that cannot reach your internal systems.

### Output in HTML

If your server builds HTML from data, a comment such as `<script>...</script>` runs in the browser of every reader. This is **XSS**, cross-site scripting. Template engines escape values by default, so `<` becomes `&lt;`. The danger lies in the special syntax that switches this off. As a second wall, send a `Content-Security-Policy` header that forbids scripts from unknown places. The package `helmet` sets this header and several others for Express.

### CORS is not a wall around your server

By default, a browser does not let a page of site A read answers from site B. With **CORS** headers, B allows it for certain origins. Three misunderstandings are common:

- CORS protects users in browsers. It does not stop `curl` or another server.
- Sending back any `Origin` together with `Access-Control-Allow-Credentials: true` lets every site read data with your users' cookies. Compare with a fixed list.
- A CORS error is not repaired by the client. The server must send the headers.

### Limits

Each thing without a limit can be used to stop your service: the size of a body, the length of a text for a regular expression, the page size of a list, the number of sign-in attempts, the time of a request, the number of open connections. Set each on purpose.

### Dependencies and the process

- Commit the lock file, use `npm ci`, read `npm audit`, and update in small steps.
- Run as a normal user and not as root. If someone breaks in, the damage is smaller.
- Current Node.js has a **permission model**. With `--permission`, a process may use files, child processes and workers only as far as flags such as `--allow-fs-read` permit.
- Turn off the header `x-powered-by` with `app.disable("x-powered-by")`. It helps only attackers who search for versions.

### The checklist

| Attack | Main protection |
|---|---|
| SQL injection | parameters |
| command injection | `execFile` with a list, no shell |
| path traversal | resolve, then check the root |
| XSS | escaping, content security policy |
| CSRF | `sameSite` cookies, token or origin check |
| foreign objects by id | ownership in every query |
| mass assignment, prototype pollution | schema with known fields |
| SSRF | allowed hosts, check of the final address |
| guessing passwords | slow hash, rate limit |
| overload | limits for size, time and number |

### Exercise

Find four security problems.

```javascript
app.use(cors({ origin: true, credentials: true }));
app.get("/proxy", async (req, res) => {
  const answer = await fetch(req.query.url);
  res.send(await answer.text());
});
app.get("/hello", (req, res) => res.send(`<h1>Hi ${req.query.name}</h1>`));
app.use((err, req, res, next) => res.status(500).send(err.stack));
```

### Solution

- `origin: true` returns every origin, and with `credentials` any website can read data in the name of a signed-in user.
- `/proxy` loads any address, also internal ones. That is SSRF. It also sends the foreign text as HTML from your own site.
- `/hello` writes a query value into HTML without escaping, which is XSS.
- The error handler shows the stack to everybody, with paths and names of packages.

### Key points

- Prototype pollution changes all objects through the key `__proto__`. Accept only known fields.
- When a user chooses the address that your server loads, check the final IP address or use a fixed list.
- CORS controls which web pages may read answers. It is no access control.
- Put a limit on everything that a client controls.

### Questions

Question: What is prototype pollution?
Answer: An attacker sends keys such as __proto__, and a careless merge writes them to Object.prototype. Then every object in the process seems to have the new property, for example isAdmin. Schemas with known fields and blocking these keys prevent it.

Question: What does CORS protect, and what does it not protect?
Answer: It controls which other websites may read responses in a browser. It does not stop requests from tools or servers, and it does not replace sign-in or permission checks.

Question: How would you secure a feature that fetches a web address entered by a user?
Answer: Allow only http and https, and if possible only certain hosts. Otherwise resolve the name, refuse private and local addresses, connect to exactly the checked address, repeat the check for redirects, and set limits for time and size. A separate network without access to internal systems is the strongest measure.

Question: Which security measures do you check first in a new Express app?
Answer: Validation of all input, parameters in SQL, ownership checks per object, cookie options, rate limits on sign-in, security headers with helmet, a strict CORS list, no stack traces to clients, and up-to-date dependencies.

## Testing services with the built-in runner
Every change can break something that worked. Tests tell you so within seconds, before your users do. Node.js has a test runner and an assertion module built in, so you can start without any package. Others, such as Vitest and Jest, follow the same ideas with more comfort.

### The first tests

```javascript
// price.test.js
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { priceWithDiscount } from "./price.js";

describe("priceWithDiscount", () => {
  test("lowers the price by the percentage", () => {
    assert.equal(priceWithDiscount(2000, 10), 1800);
  });
  test("refuses more than 100 percent", () => {
    assert.throws(() => priceWithDiscount(2000, 101), /percent/);
  });
});
```

`node --test` finds files such as `price.test.js` and files in a folder named `test`, runs each file in its own process, and ends with exit code 1 if a test fails. Useful options are `--watch`, `--test-name-pattern="refuses"` and `--experimental-test-coverage`.

Import `assert/strict`. In the older version, `assert.equal(1, "1")` passes, because it compares with `==`.

| Assertion | Use |
|---|---|
| `equal(actual, expected)` | numbers, texts, the same object |
| `deepEqual(actual, expected)` | contents of objects and arrays |
| `throws(fn, /text/)` | a function that throws |
| `await rejects(promise, /text/)` | a promise that rejects |
| `match(text, /pattern/)` | parts of a text |
| `ok(value)` | anything that is truthy |

Forgetting `await` before `rejects` is a common mistake. The test then ends before the check has happened.

### What to test where

- **Unit tests** check rules without a database or network. They are fast, so write many of them for services and calculations.
- **Integration tests** check that parts fit together, such as a repository with a real database, or a route with its middleware.
- **End-to-end tests** use the whole system from the outside. They are slow, so keep a few for the most important ways through the product.

A server has much code that only connects parts, and there integration tests find more bugs than unit tests with many replacements.

### Replacing the outside world

A test must not send real mails. Because your services receive their dependencies, you pass a replacement. `mock.fn` creates a function that records its calls.

```javascript
import { mock } from "node:test";
import assert from "node:assert/strict";

async function register({ users, mailer }, email) {
  if (await users.exists(email)) throw new Error("already registered");
  await users.add(email);
  await mailer.send(email, "Welcome");
}

const rows = new Set(["old@example.com"]);
const users = {
  exists: async (email) => rows.has(email),
  add: async (email) => rows.add(email),
};
const mailer = { send: mock.fn(async () => {}) };

await register({ users, mailer }, "new@example.com");
assert.equal(mailer.send.mock.callCount(), 1);
assert.deepEqual(mailer.send.mock.calls[0].arguments,
  ["new@example.com", "Welcome"]);

await assert.rejects(
  register({ users, mailer }, "old@example.com"), /already/);
assert.equal(mailer.send.mock.callCount(), 1);
console.log("all checks passed");
```

Output:
```text
all checks passed
```

The `users` object is a **fake**: a small working version in memory. The mailer is a **mock** that remembers how it was called. Prefer fakes, and check results. If a test checks every internal call, it breaks at each change of the code, although nothing is wrong for the user.

For time, do not wait in tests. Pass in a clock, or use `mock.timers`, which moves the time forward by hand.

### Testing an API

Start the app on a free port and use `fetch`. The test then covers routing, parsing, validation and the error handler.

```javascript
import http from "node:http";
import assert from "node:assert/strict";
import { once } from "node:events";

function createApp({ orders }) {
  return http.createServer(async (req, res) => {
    const send = (status, body) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(body));
    };
    const id = req.url.match(/^\/orders\/(\d+)$/)?.[1];
    const order = id && (await orders.find(Number(id)));
    return order ? send(200, order) : send(404, { error: "not found" });
  });
}

const orders = { find: async (id) => (id === 1 ? { id, item: "lamp" } : null) };
const server = createApp({ orders }).listen(0);
await once(server, "listening");
const get = async (path) => {
  const response = await fetch(
    `http://localhost:${server.address().port}${path}`);
  return { status: response.status, body: await response.json() };
};

try {
  assert.deepEqual(await get("/orders/1"),
    { status: 200, body: { id: 1, item: "lamp" } });
  assert.equal((await get("/orders/2")).status, 404);
  console.log("api works");
} finally {
  server.close();
}
```

Output:
```text
api works
```

In a test file, the start stands in `before` and the closing in `after`, so that the port is free even when a test fails. The package `supertest` offers a shorter way to write such requests for Express.

### Tests with a database

Use the same kind of database as in production, for example in a container, because another one behaves differently. Give each test a clean state. A fast way is to start a transaction before each test and roll it back afterwards. Or delete the tables' content between tests.

### Debugging instead of guessing

When a test fails and you do not see why, stop the program at the right place. Start it with `node --inspect-brk file.js` and open `chrome://inspect` in Chrome, or press the debug button of your editor. You can then set a **breakpoint**, look at all variables, and go on line by line. The statement `debugger;` in the code works as a breakpoint too. For a quick look, `console.dir(value, { depth: null })` prints nested objects completely, and `NODE_DEBUG=http node app.js` shows what the module `http` does inside.

### Tests that fail sometimes

A test that fails without a change of the code is **flaky**, and people soon ignore it. Usual reasons are fixed waiting times, a dependency on the order of tests, shared data, the current date, and a fixed port. Repair such a test at once or remove it.

### Exercise

This function is hard to test. Change it so that a test needs no network and gives the same result every day.

```javascript
import { sendMail } from "./mail.js";
export async function remind(order) {
  const days = (Date.now() - order.createdAt) / 86_400_000;
  if (days > 14) await sendMail(order.email, "Please pay");
}
```

### Solution

```javascript
export function createReminder({ sendMail, now = Date.now }) {
  return async (order) => {
    const days = (now() - order.createdAt) / 86_400_000;
    if (days <= 14) return false;
    await sendMail(order.email, "Please pay");
    return true;
  };
}

const mails = [];
const remind = createReminder({
  sendMail: async (to) => mails.push(to),
  now: () => 20 * 86_400_000,
});
console.log(await remind({ email: "ana@example.com", createdAt: 0 }));
console.log(await remind({ email: "ben@example.com", createdAt: 1e9 }), mails);
```

Output:
```text
true
false [ 'ana@example.com' ]
```

The mail function and the clock are passed in. The returned value also makes the decision visible, so a test does not have to look only at the mails.

### Key points

- `node --test` runs test files, and `node:assert/strict` compares strictly.
- Test rules with unit tests, and routes and queries with integration tests.
- Pass dependencies in. Use a fake for state and a mock where the call itself matters.
- Test an API over real HTTP on port 0, and close the server afterwards.
- Always `await` the check `assert.rejects`.

### Questions

Question: What is the difference between a unit test and an integration test?
Answer: A unit test checks one piece of logic alone, with replacements for the outside, and runs in milliseconds. An integration test checks that several real parts work together, such as a route, its validation and a database.

Question: What is the difference between a mock and a fake?
Answer: A fake is a simple working version, such as a repository in memory, and tests look at the result. A mock records calls, and the test checks how it was called. Too many mocks tie the tests to the internal structure.

Question: A test passes even when the function does not reject as expected. What is the likely mistake?
Answer: The await before assert.rejects is missing. The test function finishes before the promise settles, so the failed check comes too late. Await it or return it.

Question: How do you test code that depends on the current time?
Answer: Pass the clock in as a function, or use mocked timers. Then the test sets the time and does not wait, and it gives the same result on every day.

## Deployment, health checks and graceful shutdown
A new version goes live several times a week, in some teams several times a day. Each time, old processes stop and new ones start while users are busy. If this is not prepared, every deployment produces failed requests.

### A container image

A **container image** holds your program with the right version of Node.js, so it runs the same everywhere.

```dockerfile
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-slim
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
USER node
EXPOSE 3000
CMD ["node", "dist/server.js"]
```

- The two package files are copied first. As long as they do not change, the slow install step comes from the cache.
- The second stage has no development packages and no source files, so the image is smaller and has less to attack.
- `USER node` runs the program without administrator rights.
- `CMD` starts `node` directly. With `npm start`, npm is the first process, and the signal to stop may not reach your program correctly.

Put `node_modules`, `.env` and `.git` into a `.dockerignore` file.

### The signal to stop

To stop a process, the platform sends the signal **SIGTERM**. After some time, 30 seconds by default in Kubernetes and 10 in Docker, it sends **SIGKILL**, which cannot be handled. Without a handler for SIGTERM, a normal Node.js process ends at once, and running requests break. As the first process in a container, it may even ignore SIGTERM, because the system gives process 1 no default reaction. Then each stop takes the full waiting time and ends with a kill.

A **graceful shutdown** uses the time between the two signals.

```javascript
import http from "node:http";
import { once } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";

const steps = [];
const pool = { end: async () => steps.push("pool closed") };
let stopping = false;
const server = http.createServer(async (req, res) => {
  await sleep(50);
  steps.push("request finished");
  if (stopping) res.setHeader("connection", "close");
  res.end("done");
});

async function shutdown(signal) {
  if (stopping) return;
  stopping = true;
  steps.push(signal);
  const force = setTimeout(() => process.exit(1), 10_000);
  force.unref();
  const closed = once(server, "close");
  server.close();
  await closed;
  await pool.end();
}
process.on("SIGTERM", shutdown);

server.listen(0);
await once(server, "listening");
const url = `http://localhost:${server.address().port}`;
const answer = fetch(url).then((response) => response.text());
await sleep(20);
process.kill(process.pid, "SIGTERM");
console.log(await answer);
await fetch(url).catch(() => console.log("new request refused"));
await sleep(20);
console.log(steps);
```

Output:
```text
done
new request refused
[ 'SIGTERM', 'request finished', 'pool closed' ]
```

The order matters:

1. Stop accepting new connections with `server.close()`. Current versions also close connections that are idle at this moment. A connection with a running request would stay open for some seconds after the answer, so the example sends `connection: close` while it is stopping.
2. Wait for running requests.
3. Close what they needed: the database pool, the queue, the log.
4. If something hangs, a timer forces the end. `unref` lets the process finish earlier when all is done.

Long connections, such as WebSockets and SSE, do not finish by themselves. Close them on purpose, or `close` waits until the timer strikes. Handle `SIGINT` in the same way, which comes from Ctrl+C.

### Health checks

The platform must know which process may get traffic. Two questions need two addresses:

| Check | Question | When it fails |
|---|---|---|
| **liveness** | is the process stuck? | the platform restarts it |
| **readiness** | can it serve requests now? | it gets no traffic, but is not restarted |

Liveness should answer with a simple 200 and look at nothing else. If it asks the database, a short database problem restarts all your processes at once, which makes everything worse. Readiness may check the most important dependency. During a shutdown it reports 503.

In Kubernetes, the removal from the load balancer and SIGTERM happen at about the same time. So a few new requests still arrive after the signal. Wait some seconds before you call `server.close()`, with a `preStop` pause or in your handler.

### Behind a proxy

In front of the processes stands a **reverse proxy** or load balancer. It handles HTTPS, compression and static files, and spreads requests. Its keep-alive time must be shorter than yours. If your server closes an idle connection at the moment the proxy sends a request on it, the user gets a 502. The default `server.keepAliveTimeout` is only 5 seconds in many versions, which is shorter than the time of common load balancers. So set it to more than theirs, for example 65 seconds for a proxy with 60, and keep `server.headersTimeout` above that value.

### Releasing safely

- With a **rolling** release, new processes replace old ones step by step, so old and new code run at the same time. The database and the messages must fit both.
- With a **canary** release, a small part of the users gets the new version first. You compare its errors with the old version and continue or go back.
- A way back must be quick: the previous image still exists, and migrations were compatible.

The memory limit of the container and that of Node.js must fit together. If V8 believes that it may use more than the container allows, the system kills the process without a message, and the exit code is 137. Set `--max-old-space-size` in megabytes to about three quarters of the limit, to leave room for buffers and threads.

### Exercise

After each deployment, the monitoring shows about 20 errors with status 502 within a few seconds. The code has no handler for SIGTERM. Describe the cause and list your changes in the right order.

### Solution

The old processes end at once, so requests that are running are cut, and the proxy still sends new ones to processes that are gone.

- Start `node` directly in the container, so that the signal arrives.
- On SIGTERM, report "not ready" and wait a few seconds until the load balancer has noticed.
- Call `server.close()`, wait for running requests, then close the pool.
- Force the end after a time below the limit of the platform.
- Check that the keep-alive time of the server is longer than that of the proxy.

### Key points

- Build small images in two stages, with `npm ci`, as a normal user, and start `node` directly.
- On SIGTERM: stop accepting, finish running requests, close resources, and force the end after a time limit.
- Liveness asks nothing from outside. Readiness decides about traffic.
- The server's keep-alive time must be longer than the proxy's.

### Questions

Question: What is a graceful shutdown, and how do you implement it?
Answer: On SIGTERM the server stops accepting new work, lets running requests finish, closes the database pool and other resources, and exits. A timer forces the exit if something hangs. So a deployment does not break requests.

Question: What is the difference between liveness and readiness?
Answer: Liveness says whether the process is stuck and must be restarted. Readiness says whether it can take traffic now. A database problem should make a process not ready at most, but not lead to a restart.

Question: A container stops only after ten seconds, each time. What is the reason?
Answer: The process does not react to SIGTERM, so the platform waits and then kills it. Often the program was started through npm or a shell that does not pass the signal on, or node is process 1 without a handler. Start node directly and handle the signal.

Question: A process disappears with exit code 137 and no error in the log. What happened?
Answer: It was ended with SIGKILL, usually because it used more memory than the container allows. I would compare the limits, set the heap size of V8 below the container's limit, and look for a memory leak.
