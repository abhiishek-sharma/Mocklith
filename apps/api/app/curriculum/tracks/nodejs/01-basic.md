---
title: The basics
level: basic
---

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

### Key points

- Most requests spend their time waiting for a database or the network.

### Questions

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

### Key points

- package.json allows a range of versions, so a fresh install can pick newer ones.

### Questions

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

### Key points

- Check that every middleware either sends a response or calls next.

### Questions

Question: A request to your Express app never gets an answer and there is no error. What would you check first in the middleware?
Answer: Check that every middleware either sends a response or calls next. If one path does neither, Express has nothing more to run and the request waits until it times out.
