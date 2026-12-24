---
title: In depth
level: advanced
---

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

### Key points

- Async only helps when the code waits for something outside.

### Questions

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

### Key points

- It should stop taking new traffic, let the running requests finish, close resources such as the database pool, and then exit.

### Questions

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

### Key points

- In a leak, the memory left after garbage collection keeps growing over time.

### Questions

Question: How do you tell a real memory leak from normal high memory use, and what do you do next?
Answer: In a leak, the memory left after garbage collection keeps growing over time. Compare two heap snapshots taken before and after repeating the action, see which objects grew, and follow the retainers to the code that holds them.
