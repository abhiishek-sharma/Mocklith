---
title: Performance and memory
level: advanced
---

## Finding out why a service is slow
"The API is slow" is not a problem that you can solve. "The p99 of `GET /orders` is 900 milliseconds, and 850 of them are one query" is. So performance work is mainly measuring.

### Four possible reasons

A request is slow because of one of these, and each has its own signs.

| Reason | Signs | Usual cure |
|---|---|---|
| waiting for something else | low processor use, long spans in traces | better queries, indexes, parallel calls, cache |
| waiting for a free place | low processor use, pool queue grows | fix leaks, tune the pool, shorten transactions |
| calculation on the main thread | one core at 100 percent, high event loop delay | profile, better algorithm, worker |
| garbage collection | memory rises and falls quickly | fewer and smaller objects, streams |

In most web services, the first row is the reason. So look at the traces, or log the time of each query and each outside call, before you open a profiler.

### Load tests

One user on your computer tells you little. A **load test** sends many requests at once and reports the throughput and the percentiles. Tools for this are `autocannon` and `k6`. This tiny version shows the principle:

```javascript
import http from "node:http";
import { once } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";

let active = 0;
let most = 0;
const server = http.createServer(async (req, res) => {
  most = Math.max(most, (active += 1));
  await sleep(5);
  active -= 1;
  res.end("ok");
}).listen(0);
await once(server, "listening");
const url = `http://localhost:${server.address().port}`;

async function load({ clients, requests }) {
  const times = [];
  let left = requests;
  await Promise.all(Array.from({ length: clients }, async () => {
    while (left-- > 0) {
      const start = performance.now();
      await (await fetch(url)).text();
      times.push(performance.now() - start);
    }
  }));
  return times.sort((a, b) => a - b);
}
const percentile = (sorted, p) =>
  sorted[Math.max(0, Math.ceil((p / 100) * sorted.length) - 1)];

const times = await load({ clients: 10, requests: 200 });
console.log(times.length, most <= 10);
console.log(percentile(times, 50) <= percentile(times, 99));
console.log(percentile([1, 2, 3, 4, 100], 50), percentile([1, 2, 3, 4, 100], 99));
server.close();
```

Output:
```text
200 true
true
3 100
```

In the last line, the middle value is 3, and the slowest is 100. The average would be 22, which describes nobody. Run the load tool on another machine if you can, use data as large as in production, and warm the server up first, because V8 needs some calls until it has compiled the busy functions.

### CPU profiles

When one core is busy, a **CPU profile** shows which functions use the time.

```bash
node --cpu-prof server.js      # writes a .cpuprofile file at the end
node --inspect server.js       # connect Chrome at chrome://inspect
```

Open the file in the performance panel of Chrome's developer tools. The **flame chart** shows functions as bars, and a wide bar took much time. Look at the **self time**, the time in the function itself without the functions it called. `--inspect` opens a door into your process, so never make its port reachable from outside.

Typical finds in Node.js servers:

- `JSON.stringify` of a large answer. Send fewer fields and use pages.
- A synchronous call in a request, such as `readFileSync` for a template.
- A search with `find` inside a loop. Build a `Map` first.
- A schema or date formatter that is created again for each row.

### Waiting in parallel

Two calls that do not depend on each other should not stand in a line.

```javascript
import { setTimeout as sleep } from "node:timers/promises";

const loadUser = () => sleep(40, "ana");
const loadOrders = () => sleep(40, ["lamp"]);

let start = performance.now();
await loadUser();
await loadOrders();
const inLine = performance.now() - start;

start = performance.now();
const [user, orders] = await Promise.all([loadUser(), loadOrders()]);
const together = performance.now() - start;
console.log(user, orders, inLine > 75, together < 75);
```

Output:
```text
ana [ 'lamp' ] true true
```

Do not take this to the extreme. `Promise.all` over 5,000 ids starts 5,000 calls at once. Limit the number, or load them with one query.

### Caching

A **cache** keeps a result so that the next request does not need the work. It can live in the memory of the process, in Redis, at a proxy, or in the browser through the header `Cache-Control`. Each cache raises two questions: how old may the answer be, and what happens when it ends?

When a popular entry ends, a hundred requests find nothing and all start the same slow query. This is a **cache stampede**. Store the promise instead of the finished value, and they share one query:

```javascript
class Cache {
  #entries = new Map();
  constructor({ ttl, max, now = Date.now }) {
    Object.assign(this, { ttl, max, now });
  }
  get(key, load) {
    const found = this.#entries.get(key);
    if (found && found.until > this.now()) return found.promise;
    const promise = Promise.resolve().then(load);
    const entry = { promise, until: this.now() + this.ttl };
    this.#entries.delete(key);
    this.#entries.set(key, entry);
    promise.catch(() => {
      if (this.#entries.get(key) === entry) this.#entries.delete(key);
    });
    if (this.#entries.size > this.max) {
      this.#entries.delete(this.#entries.keys().next().value);
    }
    return promise;
  }
}

let queries = 0;
let time = 0;
const cache = new Cache({ ttl: 1000, max: 100, now: () => time });
const top = () => cache.get("top", async () => `result ${(queries += 1)}`);
console.log(await Promise.all([top(), top(), top()]));
time = 1000;
console.log(await top(), "queries:", queries);
```

Output:
```text
[ 'result 1', 'result 1', 'result 1' ]
result 2 queries: 2
```

A failed load is removed, so an error is not remembered. `max` keeps the cache from growing for ever. The key must contain everything that the answer depends on. If a result differs per user and the user id is missing in the key, one user sees the data of another.

### Exercise

`GET /dashboard` needs 1.2 seconds. The trace shows: load user 20 ms, load 40 projects 30 ms, then for each project a query of 25 ms one after the other, and at the end 100 ms for building the JSON of 3 MB. What do you change, in which order?

### Solution

- The 40 queries take 1,000 ms, so begin there. One query for all projects brings this to perhaps 30 ms.
- Then the JSON is the largest part. A dashboard hardly shows 3 MB, so send only the needed fields. This also shortens the time on the network and frees the main thread.
- Loading the user and the projects in parallel saves at most 20 ms, and only if the projects do not need the user. It is last.

### Key points

- Measure first: traces for waiting, event loop delay and CPU profiles for calculation.
- Judge by percentiles under load, not by an average on your own computer.
- Run independent calls in parallel, but with a limit.
- A cache needs an age limit, a size limit and a complete key. Share one load among parallel requests.

### Questions

Question: An endpoint is slow, but the processor is almost idle. Where do you look?
Answer: The time is spent waiting. I look at the trace or at logged durations for slow queries, calls to other services, many small queries in a loop, and at the queue of the connection pool. A CPU profile would show nothing useful.

Question: Why do you look at the p99 and not at the average?
Answer: The average mixes many quick requests with a few very slow ones and describes no real user. The p99 shows what the slowest one percent get. With many requests per page, most users meet a slow one sooner or later.

Question: What is a cache stampede, and how do you prevent it?
Answer: A popular entry expires, and many requests run the same expensive query at once. Store the promise of the running load, so all wait for one query. With several processes, use a short lock, renew the entry before it ends, or add a random part to the lifetime.

Question: How do you find which function blocks the event loop?
Answer: I record a CPU profile under load, with --cpu-prof or the inspector, and look for wide bars and high self time. Then I replace the function, make its input smaller, or move the work to a worker.

## Memory limits, leaks and heap snapshots
A process that uses 300 MB in the morning and 1.5 GB in the evening will not see the next morning. To find the reason, you must know what kinds of memory there are, and what a leak looks like in a language that cleans up by itself.

### Kinds of memory

```javascript
const mb = (bytes) => Math.round(bytes / 1024 / 1024);

const before = process.memoryUsage();
const buffer = Buffer.alloc(50 * 1024 * 1024, 1);
const after = process.memoryUsage();
console.log(Object.keys(after));
console.log("heap grew by", mb(after.heapUsed - before.heapUsed), "MB");
console.log("buffers grew by", mb(after.arrayBuffers - before.arrayBuffers));
console.log(buffer.length > 0);
```

Output:
```text
[ 'rss', 'heapTotal', 'heapUsed', 'external', 'arrayBuffers' ]
heap grew by 0 MB
buffers grew by 50
true
```

| Field | Meaning |
|---|---|
| `heapUsed` | JavaScript objects in use |
| `heapTotal` | memory that V8 has reserved for them |
| `external` | memory outside V8 that belongs to JavaScript objects |
| `arrayBuffers` | the part of it for buffers |
| `rss` | everything that the process holds in the machine's memory |

The content of buffers lies **outside** the heap. So a service can run out of memory while its heap looks small.

### How the garbage collector works

V8 splits its heap by age. New objects go into the small **young generation**, which is cleaned often and very quickly. Objects that survive move into the **old generation**, which is cleaned rarely and with more work. Most of this work happens in parallel or in small steps, but some pauses remain. Many short-lived objects are cheap. Many objects that live for a few seconds are the bad case, because all of them are moved to the old generation before they die.

The old generation has a limit that depends on the version and the machine. When it is reached, V8 collects again and again, the program gets very slow, and then it ends with `JavaScript heap out of memory`. `--max-old-space-size=3072` sets the limit in megabytes. More memory helps if your data really needs it. With a leak, it only moves the crash to a later hour.

### What a leak is

The collector removes what nothing can reach. A **leak** is an object that your program can still reach but will never use again. The usual suspects:

- a `Map` or array at the top of a module that only grows, such as a cache without a limit,
- a listener added to a long living emitter for each request,
- a `setInterval` that nobody clears, with everything its function uses,
- a closure that holds a large object although it needs only one field,
- promises that never settle, with the whole request in their closure.

```javascript
const seen = new Map();
function remember(user) {
  seen.set(user, Date.now());
}

const lastSeen = new WeakMap();
function rememberWeakly(user) {
  lastSeen.set(user, Date.now());
}

for (let i = 0; i < 1000; i++) {
  const user = { id: i };
  remember(user);
  rememberWeakly(user);
}
console.log(seen.size, "users can never be removed");
```

Output:
```text
1000 users can never be removed
```

The `Map` holds each user strongly. A `WeakMap` does not: when the user object is gone from everywhere else, its entry disappears too. It fits notes about objects that belong to someone else. It cannot be counted or walked through, and its keys must be objects or symbols that are not registered. For a cache with text keys you need a size limit instead.

### Is it a leak at all?

Memory that goes up and down is normal. The collector waits until it is worth the work. Look at the **lowest points** after each large collection. If they rise hour after hour under the same load, something is kept. If `heapUsed` is flat but `rss` rises, look at buffers and native packages.

### Finding it with snapshots

A **heap snapshot** is a file with all objects of the heap and who refers to whom.

1. Start the server, let it warm up, and take a first snapshot.
2. Do the suspicious action many times, for example 1,000 requests with a load tool.
3. Take a second snapshot.
4. Load both in the memory panel of Chrome's developer tools and choose the comparison. Sort by the growth in number or size.
5. Pick an object that should be gone and read its **retainers**, the chain of references that keeps it. At the end of the chain stands the guilty variable.

A clear number is a good sign: after 1,000 requests, exactly 1,000 more objects of one kind.

You take a snapshot through `--inspect`, with `v8.writeHeapSnapshot()` in the code, or with a signal: `node --heapsnapshot-signal=SIGUSR2 server.js`, and then `kill -USR2` with the process id. The process stands still meanwhile and may need as much memory again as the heap has. So take the instance out of the load balancer first. The file contains all texts in memory, with tokens and personal data. Treat it as a secret.

`--heapsnapshot-near-heap-limit=1` writes a snapshot just before the memory ends, which helps with a crash that comes only at night.

### Watching

Report `process.memoryUsage()` and `v8.getHeapStatistics().heap_size_limit` as metrics, and set an alarm at about 80 percent of the limit. Restarting each night hides a leak and can save a weekend, but it is no repair.

### Exercise

Find the leak and correct it.

```javascript
const prices = new EventEmitter();

app.get("/live-price", (req, res) => {
  res.writeHead(200, { "content-type": "text/event-stream" });
  prices.on("change", (price) => res.write(`data: ${price}\n\n`));
});
```

### Solution

Each visitor adds a listener that is never removed. The listener holds `res`, and `res` holds the socket and all its buffers. After the visitor has left, `write` continues for a dead response.

```javascript
app.get("/live-price", (req, res) => {
  res.writeHead(200, { "content-type": "text/event-stream" });
  const send = (price) => res.write(`data: ${price}\n\n`);
  prices.on("change", send);
  res.on("close", () => prices.off("change", send));
});
```

`close` comes in every case, also when the client disconnects without a word. `send` has a name now, because `off` needs the same function.

### Key points

- `heapUsed` is JavaScript objects, buffers live outside the heap, and `rss` is the whole process.
- A leak is memory that is still reachable by accident: growing maps, listeners, timers, closures.
- Judge by the lowest points after collections, not by single peaks.
- Compare two heap snapshots and follow the retainers.
- A larger heap limit does not cure a leak.

### Questions

Question: How can a program with garbage collection leak memory?
Answer: The collector removes only what cannot be reached. If a module-level map, a listener or a timer still refers to an object, it stays, even if it is never used again.

Question: Describe how you find a memory leak in production.
Answer: First I confirm that the memory after collections keeps rising. Then I take one instance out of traffic, or repeat the load on a test system, take a heap snapshot, run many requests, and take a second one. The comparison shows which objects grew, and their retainers lead to the code that holds them.

Question: The heap is stable at 200 MB, but the process grows to 2 GB. What could it be?
Answer: Memory outside the V8 heap: buffers, native packages or many worker threads. I look at external and arrayBuffers. A typical reason is streams without backpressure or buffers that are kept in a list.

Question: What do you do about "JavaScript heap out of memory"?
Answer: I find out whether the data is large by design or whether there is a leak. For large data I process it as a stream or in pages, or raise the limit within the memory of the machine. For a leak I use snapshots, because more memory only delays the crash.
