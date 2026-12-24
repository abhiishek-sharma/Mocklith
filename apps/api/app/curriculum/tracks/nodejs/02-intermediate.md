---
title: Going further
level: intermediate
---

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

### Key points

- Express 5 passes the error to the error handler by itself.

### Questions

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

### Key points

- It is the signal from a slow receiver that the source should pause.

### Questions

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

### Key points

- The client controls every field in it.

### Questions

Question: Why is it dangerous to pass req.body straight into a database update?
Answer: The client controls every field in it. A user could add fields you did not expect, such as a role or an owner id, and change data they should not. Validate the body and copy only the allowed fields.
