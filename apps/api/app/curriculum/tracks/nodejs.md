---
title: Node.js and Express
group: frameworks
summary: Write fast servers with the event loop, streams, middleware and safe error handling.
aliases: Node.js, NodeJS, Node JS, Express.js, ExpressJS
---

# Basic

## One thread and an event loop
Node.js runs your JavaScript on one main thread. When it must wait for a file, a database or the network, it hands the waiting to the system and goes on with other work. When the result is ready, a callback is put in a queue, and the event loop runs it as soon as the current code has finished. Because of this, one process can hold thousands of open connections. It also means that nothing else runs while your code is busy. A finished promise continues before a timer that is also ready.

```javascript
setTimeout(() => console.log('timer'), 0);

Promise.resolve().then(() => console.log('promise'));

console.log('main code');
```

Output:
```text
main code
promise
timer
```

Question: How can one JavaScript thread serve many users at the same time?
Answer: Most requests spend their time waiting for a database or the network. Node.js does not block while it waits. It handles other requests and runs the callback when the result is ready.

## Modules and package.json
A Node.js project is split into modules, and each file is one module with its own private scope. Modern code uses `import` and `export`. Set `"type": "module"` in `package.json` to use them in `.js` files. Older code uses `require` and `module.exports`, which is called CommonJS. `package.json` lists your dependencies as version ranges. The lock file records the exact versions that were installed, so commit it. In automated builds use `npm ci`, which installs exactly what the lock file says and fails if the two files do not match.

```json
{
  "name": "orders-api",
  "type": "module",
  "scripts": {
    "start": "node server.js",
    "test": "node --test"
  },
  "dependencies": {
    "express": "^5.0.0"
  }
}
```

Question: Your app works on your computer but breaks on the build server after a fresh install. How does the lock file help?
Answer: package.json allows a range of versions, so a fresh install can pick newer ones. The lock file records the exact versions, and npm ci installs only those, so every machine gets the same code.

## Express routes and middleware
Express matches a request to a handler by method and path. Middleware is a function that runs before the handler and receives the request, the response and `next`. It can add data to the request, end the request, or call `next()` to go on. Use it for work that many routes share, such as logging, parsing JSON or checking a login. Order matters: Express runs functions in the order you register them. If a middleware neither sends a response nor calls `next()`, the request hangs.

```javascript
import express from 'express';

const app = express();
app.use(express.json());

function requireKey(req, res, next) {
  if (!req.get('x-api-key')) return res.status(401).json({ error: 'Key missing' });
  next();
}

app.get('/health', (req, res) => res.json({ ok: true }));
app.get('/orders/:id', requireKey, (req, res) => {
  res.json({ id: req.params.id });
});

app.listen(3000);
```

Question: A request to your Express app never gets an answer and there is no error. What would you check first in the middleware?
Answer: Check that every middleware either sends a response or calls next. If one path does neither, Express has nothing more to run and the request waits until it times out.

# Intermediate

## Errors in async handlers
Express sends errors to an error handler, a middleware with four parameters that you register last. In Express 5, an async handler that throws passes the error there by itself. In Express 4 it does not, so you must catch the error and call `next(err)`, or the request hangs. An error inside an old-style callback is outside the promise in both versions, so it still needs its own handling.

Send the client a short, safe message and log the full error on the server. A stack trace in the response can reveal file paths and queries.

```javascript
app.get('/users/:id', async (req, res) => {
  const user = await users.findById(req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json(user);
});

app.use((err, req, res, next) => {
  req.log.error(err);
  if (res.headersSent) return next(err);
  res.status(500).json({ error: 'Something went wrong' });
});
```

Question: What is different about a rejected promise in a route handler in Express 4 and Express 5?
Answer: Express 5 passes the error to the error handler by itself. Express 4 does not notice it, so you must catch it and call next with the error, or the client gets no answer.

## Streams and backpressure
A stream handles data in small pieces, so you can send a file of several gigabytes while using little memory. Reading the whole file first would keep all of it in memory for each user. The hard part is a fast source with a slow receiver. Backpressure is the signal that tells the source to pause until the receiver has caught up. If you write in a loop and ignore the return value of `write`, the data piles up in memory. `pipeline` handles this for you, and it also closes all streams when one of them fails.

```javascript
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const source = Readable.from(['ada,3\n', 'lin,5\n']);
const upper = new Transform({
  transform(chunk, encoding, done) {
    done(null, chunk.toString().toUpperCase());
  },
});

await pipeline(source, upper, process.stdout, { end: false });
```

Output:
```text
ADA,3
LIN,5
```

Question: What is backpressure, and what happens if you ignore it?
Answer: It is the signal from a slow receiver that the source should pause. If you ignore it, the unsent data collects in memory, and the process can slow down or run out of memory.

## Parse, limit and validate input
Data from a client can be wrong or hostile. Treat it in three steps. Parse it with `express.json()`, which fills `req.body`. Limit its size, so one huge body cannot fill the memory. Validate the shape and the types before any other code uses it, by hand or with a schema library. TypeScript types do not help here, because they are gone when the program runs.

Then copy only the fields you expect. If you pass the whole body to a database update, a user can add a field such as `role` and give themselves more rights.

```javascript
app.use(express.json({ limit: '50kb' }));

app.patch('/profile', requireUser, async (req, res) => {
  const { displayName } = req.body ?? {};
  if (typeof displayName !== 'string' || displayName.length > 60) {
    return res.status(400).json({ error: 'displayName must be a short text' });
  }
  await users.update(req.user.id, { displayName });
  res.status(204).end();
});
```

Question: Why is it dangerous to pass req.body straight into a database update?
Answer: The client controls every field in it. A user could add fields you did not expect, such as a role or an owner id, and change data they should not. Validate the body and copy only the allowed fields.

# Advanced

## CPU work blocks everyone
One slow synchronous function stops the event loop, so every user waits, health checks included. Common causes are large `JSON.parse` calls, a regular expression that backtracks for a long time, synchronous file calls and image work. Adding `async` to the function does not help, because the calculation still runs on the main thread. Move it to a worker thread, preferably from a pool of reused workers, or to a separate job service.

Some built-in work, such as most file calls, DNS lookups through `dns.lookup` and password hashing, already runs on a small internal thread pool. It has four threads by default. Many slow hashes at once can therefore delay file reads. Measure the event loop delay to notice these problems early.

```javascript
import { monitorEventLoopDelay } from 'node:perf_hooks';

const delay = monitorEventLoopDelay({ resolution: 20 });
delay.enable();

setInterval(() => {
  metrics.gauge('event_loop_p99_ms', delay.percentile(99) / 1e6);
  delay.reset();
}, 10_000).unref();
```

Question: A report function takes two seconds of pure calculation. Why does marking it async not fix the slow server?
Answer: Async only helps when the code waits for something outside. Pure calculation still occupies the single main thread for two seconds, so nothing else can run. It must move to a worker thread or another process.

## Graceful shutdown
When a new version is deployed, the platform sends `SIGTERM` and kills the process after a short time. If you exit at once, requests in progress fail. Instead, first report as not ready, so that no new traffic arrives. Then stop accepting connections, let running requests finish, close the database pool and exit. Add a timer that forces the exit in case one request never ends.

`server.close` waits for open connections. Long ones, such as WebSockets, must be ended by your own code. Also make sure the signal reaches Node.js: in a container, starting the app through a shell or a script runner can hide it. After an uncaught exception, log it and exit, because the state of the process can no longer be trusted.

```javascript
const server = app.listen(3000);

process.on('SIGTERM', () => {
  ready = false;
  setTimeout(() => process.exit(1), 10_000).unref();
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
});
```

Question: Users see a few failed requests on every deploy. What should the process do when it receives SIGTERM?
Answer: It should stop taking new traffic, let the running requests finish, close resources such as the database pool, and then exit. A time limit forces the exit if something hangs.

## Finding memory leaks
A leak in Node.js is usually memory that your code can still reach by accident, so the garbage collector must keep it. Typical causes are a cache with no size limit, event listeners added for each request, and closures or timers that hold large objects. The sign is memory that keeps rising after each collection, not one high number.

To find it, take a heap snapshot, repeat the suspected action many times, take a second one and compare which objects grew. Follow the retainers, which show who still holds them. A snapshot pauses the process and needs a lot of extra memory, so take the instance out of traffic first. If the heap is steady but total memory grows, look at buffers and native modules, which live outside the JavaScript heap.

```javascript
const cache = new Map();
const MAX = 1000;

export function remember(key, value) {
  cache.delete(key);
  cache.set(key, value);
  if (cache.size > MAX) cache.delete(cache.keys().next().value);
}
```

Question: How do you tell a real memory leak from normal high memory use, and what do you do next?
Answer: In a leak, the memory left after garbage collection keeps growing over time. Compare two heap snapshots taken before and after repeating the action, see which objects grew, and follow the retainers to the code that holds them.
