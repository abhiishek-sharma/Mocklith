---
title: Project: a room booking API
level: advanced
---

## Project step 1: plan, rules and storage
In this chapter you build a complete service in two steps: an API with which employees book meeting rooms. It uses only the standard library, so you can see every part. The same structure works with Express and PostgreSQL. Take your time and type the code yourself.

### What it must do

- A signed-in user books a room for a period, and the period must lie in the future.
- Two bookings of one room must never overlap.
- Everybody can see the bookings of a room for one day.
- Only the owner can cancel a booking.

Write such a list first. Each line becomes a test later.

### The API on paper

| Request | Success | Errors |
|---|---|---|
| `POST /rooms/:room/bookings` | 201 with the booking | 400, 401, 409 |
| `GET /rooms/:room/bookings?day=2026-05-04` | 200 with a list | 400 |
| `DELETE /bookings/:id` | 204 | 401, 404 |

A booking that overlaps another one is a conflict with the present state, so 409 fits. A foreign booking gives 404, so nobody can test which ids exist.

### Files

```text
booking-api/
  package.json        "type": "module", scripts for start and test
  src/
    rules.js          pure functions: check a booking
    repository.js     all SQL
    service.js        connects rules and storage
    app.js            HTTP: routes, sign-in, errors
    server.js         settings, start, shutdown
  test/
```

The dependencies point in one direction. `app.js` knows the service, the service knows the repository, and never the other way round.

### Rules without a database

Begin with the part that has no outside world. Times are whole minutes since 1970 in UTC. Integers compare easily, and time zones are a matter of the display.

```javascript
export class AppError extends Error {
  constructor(status, code, message) {
    super(message);
    Object.assign(this, { status, code });
  }
}
const invalid = (message) => new AppError(400, "invalid", message);

export function readBooking(input, now) {
  const { start, end, title } = Object(input);
  const times = [start, end].map((text) =>
    typeof text === "string" && text.endsWith("Z")
      ? Date.parse(text) / 60_000
      : NaN);
  if (!times.every(Number.isInteger)) {
    throw invalid("start and end must be UTC times in full minutes");
  }
  const [from, to] = times;
  if (from <= now) throw invalid("start must be in the future");
  if (to - from < 15 || to - from > 480) {
    throw invalid("a booking lasts from 15 minutes to 8 hours");
  }
  if (typeof title !== "string" || !title.trim() || title.length > 80) {
    throw invalid("title must have 1 to 80 characters");
  }
  return { from, to, title: title.trim() };
}

const now = Date.parse("2026-05-04T08:00:00Z") / 60_000;
const good = {
  start: "2026-05-04T09:00:00Z", end: "2026-05-04T10:00:00Z", title: " Plan ",
};
const { from, to, title } = readBooking(good, now);
console.log(to - from, title);
for (const change of [
  { start: "tomorrow" }, { start: "2026-05-04T07:00:00Z" },
  { end: "2026-05-04T09:05:00Z" }, { title: "" },
]) {
  try {
    readBooking({ ...good, ...change }, now);
  } catch (error) {
    console.log(error.status, error.message);
  }
}
```

Output:
```text
60 Plan
400 start and end must be UTC times in full minutes
400 start must be in the future
400 a booking lasts from 15 minutes to 8 hours
400 title must have 1 to 80 characters
```

`now` is a parameter, so a test decides what time it is. `Date.parse` returns `NaN` for text that is no date, and `Number.isInteger` rejects both this and times with seconds. The `Z` at the end is required, because a time without a zone would be read in the zone of the server.

### When do two periods overlap?

People often write four cases with `or`. One condition is enough. Two periods overlap if each one starts before the other one ends:

```javascript
const overlap = (a, b) => a.from < b.to && b.from < a.to;

const meeting = { from: 10, to: 20 };
console.log(overlap(meeting, { from: 15, to: 25 }));
console.log(overlap(meeting, { from: 12, to: 13 }));
console.log(overlap(meeting, { from: 20, to: 30 }));
```

Output:
```text
true
true
false
```

The end does not belong to the period, so a meeting may start at the minute at which another one ends.

### The repository

All SQL stands in one file. The important question is what happens when two people book the same room at the same moment. If the program first looks for conflicts and then inserts, both may look before either inserts. So the check and the insert must be **one step** for the database.

```javascript
import { DatabaseSync } from "node:sqlite";

export function createRepository(file) {
  const db = new DatabaseSync(file);
  db.exec(`CREATE TABLE IF NOT EXISTS bookings (
    id INTEGER PRIMARY KEY,
    room TEXT NOT NULL, user_id INTEGER NOT NULL, title TEXT NOT NULL,
    start_min INTEGER NOT NULL, end_min INTEGER NOT NULL,
    CHECK (start_min < end_min)) STRICT;
    CREATE INDEX IF NOT EXISTS by_room ON bookings (room, start_min);`);

  const insert = db.prepare(`
    INSERT INTO bookings (room, user_id, title, start_min, end_min)
    SELECT :room, :userId, :title, :from, :to
    WHERE NOT EXISTS (
      SELECT 1 FROM bookings
      WHERE room = :room AND start_min < :to AND end_min > :from)
    RETURNING id`);
  const list = db.prepare(`
    SELECT id, title, start_min AS "from", end_min AS "to" FROM bookings
    WHERE room = ? AND start_min < ? AND end_min > ? ORDER BY start_min`);
  const remove = db.prepare(
    "DELETE FROM bookings WHERE id = ? AND user_id = ?");

  return {
    add: (booking) => insert.get(booking)?.id ?? null,
    list: (room, from, to) => list.all(room, to, from).map((r) => ({ ...r })),
    remove: (id, userId) => remove.run(id, userId).changes === 1,
    close: () => db.close(),
  };
}

const bookings = createRepository(":memory:");
const base = { room: "blue", userId: 1, title: "Plan" };
console.log(bookings.add({ ...base, from: 600, to: 660 }));
console.log(bookings.add({ ...base, from: 630, to: 700 }));
console.log(bookings.add({ ...base, from: 660, to: 700 }));
console.log(bookings.list("blue", 0, 650));
console.log(bookings.remove(1, 2), bookings.remove(1, 1));
bookings.close();
```

Output:
```text
1
null
2
[ { id: 1, title: 'Plan', from: 600, to: 660 } ]
false true
```

The insert takes its values from a `SELECT` that returns a row only if no overlapping booking exists. SQLite runs one writing statement at a time, so nothing can come between. `remove` has the owner in its condition, so a foreign booking is simply not found.

> PostgreSQL runs statements in parallel, so there this query alone is not enough. Use an exclusion constraint on the room and the time range, which the database checks itself, or lock the row of the room at the start of the transaction.

### Exercise

Add a rule: a user may have at most three bookings that end in the future. Where do you put it, and which gap must you think about?

### Solution

Add `countOpen(userId, now)` to the repository, with `SELECT COUNT(*) ... WHERE user_id = ? AND end_min > ?`, and let the service throw an error with the status 409 at three or more. The gap is the same as with overlaps: two requests at once can both count two. If the limit is only for order, that may be acceptable. If it must hold strictly, put the condition into the insert as a second part of its `WHERE`, so that the database checks both in one step.

### Key points

- Write the rules and the API on paper before the code.
- Keep rules in pure functions, and pass in the time.
- Two periods overlap if each starts before the other ends.
- Check and insert in one step, or two parallel requests break the rule.
- Put the owner into the condition of a delete.

### Questions

Question: How do you prevent double bookings when many requests come at the same time?
Answer: The database must decide in one step. In PostgreSQL I use an exclusion constraint on room and time range, or lock the room's row in a transaction. A check in JavaScript followed by an insert leaves a gap in which another request can insert.

Question: What is the condition for two time ranges to overlap?
Answer: The start of the first is before the end of the second, and the start of the second is before the end of the first. With a half-open range, a booking that starts exactly when another ends does not overlap.

Question: Why store times in UTC?
Answer: UTC has no change between summer and winter time, so comparisons and differences are always right. The client converts to the user's zone for display. For events that repeat at a local hour, the name of the zone must be stored too.

## Project step 2: HTTP, tests and a clean stop
The rules and the storage work. Now you add what the outside world sees: routes, sign-in, errors, and an orderly end.

### The service

The service connects the parts from step 1. It knows no HTTP.

```javascript
// src/service.js
import { AppError, readBooking } from "./rules.js";

const DAY = 24 * 60;

export function createService({ bookings, now }) {
  return {
    book(user, room, input) {
      const booking = readBooking(input, now());
      const id = bookings.add({ ...booking, room, userId: user.id });
      if (id === null) {
        throw new AppError(409, "taken", "The room is taken at this time");
      }
      return { id, room, ...booking };
    },
    list(room, day) {
      const from = Date.parse(`${day}T00:00:00Z`) / 60_000;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(from)) {
        throw new AppError(400, "invalid", "day must look like 2026-05-04");
      }
      return bookings.list(room, from, from + DAY);
    },
    cancel(user, id) {
      if (!bookings.remove(id, user.id)) {
        throw new AppError(404, "not_found", "Booking not found");
      }
    },
  };
}
```

`null` from the repository becomes an error with a meaning. The numbers 409 and 404 are the only hint of HTTP. If that bothers you, map the codes in the next file.

### The HTTP layer, complete and tested

This program contains `app.js` and an end-to-end test. To make it run alone, a small service in memory stands in for the real one. It has the same three functions, which is the benefit of passing it in.

```javascript
import http from "node:http";
import { once } from "node:events";

class AppError extends Error {
  constructor(status, code, message) {
    super(message);
    Object.assign(this, { status, code });
  }
}

async function readJson(req, limit = 10_000) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new AppError(413, "too_large", "Body too large");
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString());
  } catch {
    throw new AppError(400, "invalid", "Body is not valid JSON");
  }
}

export function createApp({ service, findUser, log }) {
  const needUser = async (req) => {
    const token = req.headers.authorization?.replace(/^Bearer /, "");
    const user = token && (await findUser(token));
    if (!user) throw new AppError(401, "sign_in", "Please sign in");
    return user;
  };
  const routes = [
    ["GET", /^\/rooms\/(\w+)\/bookings$/, async (req, url, room) =>
      [200, service.list(room, url.searchParams.get("day"))]],
    ["POST", /^\/rooms\/(\w+)\/bookings$/, async (req, url, room) => {
      const user = await needUser(req);
      return [201, service.book(user, room, await readJson(req))];
    }],
    ["DELETE", /^\/bookings\/(\d+)$/, async (req, url, id) => {
      service.cancel(await needUser(req), Number(id));
      return [204];
    }],
  ];

  async function route(req) {
    const url = new URL(req.url, "http://x");
    for (const [method, pattern, handler] of routes) {
      const match = url.pathname.match(pattern);
      if (match && method === req.method) return handler(req, url, match[1]);
    }
    throw new AppError(404, "not_found", "No such address");
  }
  return http.createServer(async (req, res) => {
    let status;
    let body;
    try {
      [status, body] = await route(req);
    } catch (error) {
      const known = error instanceof AppError;
      if (!known) log.error(error);
      status = known ? error.status : 500;
      body = { error: known ? error.code : "internal" };
    }
    res.writeHead(status, { "content-type": "application/json" });
    res.end(body === undefined ? undefined : JSON.stringify(body));
  });
}

const taken = new Map();
const service = {
  list: (room) => taken.get(room) ?? [],
  book: (user, room, { title }) => {
    if (taken.has(room)) throw new AppError(409, "taken", "Taken");
    taken.set(room, [{ id: 1, title }]);
    return { id: 1, title };
  },
  cancel: () => { throw new TypeError("a bug"); },
};
const app = createApp({
  service,
  findUser: async (token) => (token === "t-ana" ? { id: 1 } : null),
  log: { error: (error) => console.log("logged:", error.message) },
}).listen(0);
await once(app, "listening");

async function call(method, path, { token, body } = {}) {
  const response = await fetch(`http://localhost:${app.address().port}${path}`, {
    method, body, headers: token ? { authorization: `Bearer ${token}` } : {},
  });
  console.log(method, response.status, await response.text());
}
const blue = "/rooms/blue/bookings";
await call("POST", blue, { body: "{}" });
await call("POST", blue, { token: "t-ana", body: "{oops" });
await call("POST", blue, { token: "t-ana", body: '{"title":"Plan"}' });
await call("POST", blue, { token: "t-ana", body: '{"title":"Late"}' });
await call("GET", `${blue}?day=2026-05-04`);
await call("DELETE", "/bookings/1", { token: "t-ana" });
await call("GET", "/nothing");
app.close();
```

Output:
```text
POST 401 {"error":"sign_in"}
POST 400 {"error":"invalid"}
POST 201 {"id":1,"title":"Plan"}
POST 409 {"error":"taken"}
GET 200 [{"id":1,"title":"Plan"}]
logged: a bug
DELETE 500 {"error":"internal"}
GET 404 {"error":"not_found"}
```

Read the central function again. Every route returns a pair of status and body, or throws. There is exactly one place that writes a response, so a double answer or a forgotten one cannot happen. A bug gives a neutral 500 for the client and a full line in the log.

### Starting and stopping

```javascript
// src/server.js
import { createRepository } from "./repository.js";
import { createService } from "./service.js";
import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { createLogger } from "./logger.js";
import { createSessions } from "./sessions.js";

const config = loadConfig(process.env);
const log = createLogger({ level: config.logLevel });
const bookings = createRepository(config.databaseFile);
const sessions = createSessions(config);
const app = createApp({
  service: createService({
    bookings, now: () => Math.floor(Date.now() / 60_000),
  }),
  findUser: sessions.findUser,
  log,
});
app.listen(config.port, () => log.info({ port: config.port }, "listening"));

let stopping = false;
for (const signal of ["SIGTERM", "SIGINT"]) {
  process.on(signal, () => {
    if (stopping) return;
    stopping = true;
    log.info({ signal }, "stopping");
    setTimeout(() => process.exit(1), 10_000).unref();
    app.close(() => bookings.close());
  });
}
```

This file is the composition root. It creates each part once and connects them. The configuration, the logger and the sessions come from earlier lessons.

### Trying the whole service

With the files of both steps in place, start the server and book a room from a second terminal:

```bash
node --watch --env-file=.env src/server.js

curl -i -X POST http://localhost:3000/rooms/blue/bookings \
  -H "authorization: Bearer YOUR_TOKEN" \
  -H "content-type: application/json" \
  -d '{"title":"Plan","start":"2027-05-04T09:00:00Z",
       "end":"2027-05-04T10:00:00Z"}'
```

Send it twice. The first answer is 201, and the second is 409. Then test the end: start a request, press Ctrl+C in the first terminal, and check that the log says "stopping" and that the request still gets its answer.

If something does not work, go from the outside to the inside. Does the log show the request at all? If not, look at the port and the address. Which status comes back? A 404 points to the route, a 401 to the token, and a 400 to the rules. For a 500, the log has the stack, and its first line from your own folder shows the place.

### What to test

- `rules.js`: all limits, such as exactly 15 minutes and 14 minutes.
- `repository.js`: with `:memory:`, overlaps at the start, at the end, inside, around, and directly after.
- `app.js`: status codes and error format, as above.
- One test with all real parts together, from booking to cancelling.

### How it would grow

SQLite allows one process to write at a time, and `DatabaseSync` blocks the main thread during a query. For one office this is no problem, because each query takes microseconds. For many offices, use PostgreSQL with a pool. Then only `repository.js` changes, its functions become asynchronous, and the service gets some `await`. Next steps would be a mail through a job queue, live updates of the calendar with SSE, and a rate limit.

### Exercise

`DELETE /rooms/blue/bookings` gives 404, although the path exists for other methods. Change `route` so that it answers 405 in this case.

### Solution

```javascript
async function route(req) {
  const url = new URL(req.url, "http://x");
  const allowed = [];
  for (const [method, pattern, handler] of routes) {
    const match = url.pathname.match(pattern);
    if (!match) continue;
    if (method === req.method) return handler(req, url, match[1]);
    allowed.push(method);
  }
  if (allowed.length) throw new AppError(405, "method", allowed.join(", "));
  throw new AppError(404, "not_found", "No such address");
}
```

The loop remembers the methods of all patterns that fit. To be complete, the central function should also send them in the header `Allow`.

### Key points

- Let handlers return a status and a body, and write the response in one place.
- One `catch` turns known errors into their status and everything else into a logged 500.
- Because the service is passed in, the HTTP layer can be tested with a small replacement.
- `server.js` only creates parts, connects them, and handles the end.

### Questions

Question: How do you structure a small Node.js service, and why?
Answer: Rules as pure functions, a repository with all SQL, a service that connects them, a thin HTTP layer, and one start file that creates the real objects. Each layer can be tested alone, and changing the database or the framework touches one file.

Question: What is the advantage of handlers that return a result instead of writing to res?
Answer: There is one place that writes the response, so it is sent exactly once, always with the same headers and error format. The handlers also become easy to test, because the result is a plain value.

Question: You move this service from SQLite to PostgreSQL. What changes?
Answer: The repository gets a pool and asynchronous functions, and the callers await them. The protection against overlaps needs an exclusion constraint or a lock, because PostgreSQL runs transactions in parallel. The rules and the HTTP layer stay the same.
