---
title: Processes, threads and real-time work
level: advanced
---

## Child processes and running on all cores
Two different needs lead to more than one process. You may want to run **another program**, such as a tool that converts images. Or you may want to run **more copies of your own server**, because one copy uses only one processor core for JavaScript. The module `node:child_process` serves the first, and `node:cluster` the second.

### Four ways to start a program

| Function | Uses a shell | You get | Use it for |
|---|---|---|---|
| `spawn` | no | streams | long or large output |
| `execFile` | no | the whole output at the end | short output |
| `exec` | **yes** | the whole output at the end | fixed command lines with pipes |
| `fork` | no | a Node.js process with a message channel | your own scripts |

`exec` and `execFile` collect the output in memory and stop the program when it passes `maxBuffer`, which is 1 MiB by default. `spawn` gives you streams and has no such limit.

```javascript
import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import { once } from "node:events";

const run = promisify(execFile);
const { stdout } = await run(process.execPath, ["--version"]);
console.log(stdout.trim() === process.version);

const child = spawn("sort", ["-n"]);
child.stdin.end("10\n9\n100\n");
child.stdout.setEncoding("utf8");
let sorted = "";
for await (const text of child.stdout) sorted += text;
if (child.exitCode === null) await once(child, "close");
console.log(sorted.trim().split("\n"), "exit code", child.exitCode);

await run(process.execPath, ["-e", "process.exit(4)"]).catch((error) => {
  console.log("failed with code", error.code);
});
```

Output:
```text
true
[ '9', '10', '100' ] exit code 0
failed with code 4
```

A child has three streams, `stdin`, `stdout` and `stderr`, and an exit code. An exit code other than 0 makes the promise of `execFile` reject. If the program does not exist at all, the error has the code `ENOENT`, and with `spawn` it comes as an `error` event, so listen for it.

### Never put user text into a shell

`exec` passes its text to a shell, where `;`, `|` and `$()` have a meaning.

```javascript
import { execSync, execFileSync } from "node:child_process";

const name = "photo.png; echo ATTACK";
console.log(execSync(`echo ${name}`, { encoding: "utf8" }).trim());
console.log(execFileSync("echo", [name], { encoding: "utf8" }).trim());
```

Output:
```text
photo.png
ATTACK
photo.png; echo ATTACK
```

The first call ran a second command that came from the user. This is **command injection**. With `execFile` or `spawn`, each argument arrives as one piece of text, and no shell looks at it. Two dangers remain. A name that starts with `-` may be read as an option, so put `--` before file names if the tool supports it. And the option `shell: true` brings the shell back.

Give a child a time limit with the option `timeout` or with a `signal`, or a program that hangs stays forever.

### More copies of your server

JavaScript in one process uses one core. On a machine with 8 cores you can start 8 copies. The module `cluster` starts them and lets them share one port. The first process, the **primary**, accepts connections and hands them to the **workers** in turn, which is the default on all systems except Windows.

```javascript
import cluster from "node:cluster";
import http from "node:http";
import { once } from "node:events";

if (cluster.isPrimary) {
  const workers = [cluster.fork(), cluster.fork()];
  const ports = await Promise.all(workers.map(async (worker) => {
    const [address] = await once(worker, "listening");
    return address.port;
  }));
  console.log("same port:", ports[0] === ports[1]);
  const answers = new Set();
  for (let i = 0; i < 4; i++) {
    const response = await fetch(`http://localhost:${ports[0]}`, {
      headers: { connection: "close" },
    });
    answers.add(await response.text());
  }
  console.log([...answers].sort());
  for (const worker of workers) worker.kill();
} else {
  http.createServer((req, res) => {
    res.end(`worker ${cluster.worker.id}`);
  }).listen(0);
}
```

Output:
```text
same port: true
[ 'worker 1', 'worker 2' ]
```

The same file runs in all processes, and `isPrimary` tells them apart. A real primary also listens to the event `exit` and forks a new worker when one dies.

### What changes with several processes

Processes share **no memory**. All of this breaks when you go from one process to two:

- sessions, caches and counters in a variable,
- a rate limit that counts in a `Map`,
- a timer that should run a job once per night, which now runs in each process,
- WebSocket users who are connected to different processes.

Put shared state into a database or Redis. A server without own state is called **stateless**, and only such a server can be multiplied freely. In that case it does not matter whether the copies run on one machine or on twenty.

### Cluster or containers?

On platforms with containers, it is usual to run one process per container and let the platform start more containers. A crash then hits one small unit, and the platform measures and restarts each one. `cluster`, or a process manager that uses it, fits when you manage one large machine yourself.

### Exercise

A server creates previews with this call, where `file` is the name of an upload. Name two problems and write a better call.

```javascript
exec(`convert ${file} -resize 200 ${out}`);
```

### Solution

A name such as `a.png; rm -rf .` runs a second command. In addition, nothing limits the time or the number of conversions at once.

```javascript
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);
await run("convert", [source, "-resize", "200", target], { timeout: 10_000 });
```

`source` and `target` are paths that the server built from an id of its own and not from the user's file name. A job queue, which comes later in this chapter, limits how many run at the same time.

### Key points

- `spawn` streams the output, `execFile` collects it, `exec` uses a shell, and `fork` starts Node.js with messages.
- Never pass user text to a shell. Give arguments as a list.
- `cluster` runs several copies of a server on one port, and they share no memory.
- Keep shared state outside the process, so that you can run any number of copies.

### Questions

Question: What is the difference between spawn, exec and fork?
Answer: spawn starts a program and gives streams, so it suits large output. exec runs a command line in a shell and returns the collected output, which is dangerous with user input. fork starts another Node.js script and opens a channel for messages between the two.

Question: How does a Node.js server use all processor cores?
Answer: Run several processes. The cluster module starts workers that share a port, or a platform runs several containers behind a load balancer. For single heavy calculations inside one process, worker threads are the tool.

Question: You add a second process, and users are signed out at random. Why?
Answer: The sessions are in the memory of one process. A request that reaches the other process finds no session. Move the sessions to a shared store such as Redis or a database.

## Worker threads for heavy calculations
Resizing an image or building a large report keeps the main thread busy, and all other requests wait. Splitting the work into slices helps a little. A **worker thread** solves it: a second thread in the same process, with its own V8 engine, its own memory for objects and its own event loop.

### A first worker

```javascript
import { Worker, isMainThread, parentPort, workerData } from
  "node:worker_threads";
import { once } from "node:events";

if (isMainThread) {
  const worker = new Worker(new URL(import.meta.url), {
    workerData: { limit: 50_000 },
  });
  const [count] = await once(worker, "message");
  console.log("primes found:", count);
} else {
  let count = 0;
  for (let n = 2; n <= workerData.limit; n++) {
    let prime = true;
    for (let d = 2; d * d <= n && prime; d++) prime = n % d !== 0;
    if (prime) count += 1;
  }
  parentPort.postMessage(count);
}
```

Output:
```text
primes found: 5133
```

Here one file plays both roles, which keeps the example short. In a project the worker has its own file. `workerData` is the input at the start, and `postMessage` sends values in both directions. While the worker calculates, the main thread serves requests.

### What it costs to send data

Messages are **copied**, with the same method as `structuredClone`. Functions and class methods do not survive, and copying 100 MB takes time on both sides. Two ways avoid the copy.

An `ArrayBuffer` can be **transferred**. The other side gets it at once, and the sender loses it.

```javascript
const pixels = new Uint8Array([1, 2, 3]);
const { port1, port2 } = new MessageChannel();
port2.onmessage = ({ data }) => {
  console.log("received", data);
  port2.close();
};
port1.postMessage(pixels, [pixels.buffer]);
console.log("left behind:", pixels.length);
```

Output:
```text
left behind: 0
received Uint8Array(3) [ 1, 2, 3 ]
```

A `SharedArrayBuffer` is visible to both threads. Now two threads can write to the same place, and you must use `Atomics` for safe steps. A normal `counter[0] += 1` reads, adds and writes, and between these steps the other thread can do the same, so one addition is lost. `Atomics.add(counter, 0, 1)` does it in one step. Use shared memory only when you have measured that copying is the problem.

### A pool of workers

Starting a worker costs some tens of milliseconds and several megabytes. Do not start one per request. A **pool** keeps a few workers and gives them one task after the other.

```javascript
import { Worker } from "node:worker_threads";

const code = `
  const { parentPort } = require("node:worker_threads");
  parentPort.on("message", ({ id, n }) => {
    let sum = 0;
    for (let i = 1; i <= n; i++) sum += i;
    parentPort.postMessage({ id, result: sum });
  });`;

class Pool {
  #idle = [];
  #queue = [];
  #jobs = new Map();
  #nextId = 0;
  constructor(size) {
    for (let i = 0; i < size; i++) {
      const worker = new Worker(code, { eval: true });
      worker.on("message", ({ id, result }) => {
        this.#jobs.get(id)(result);
        this.#jobs.delete(id);
        this.#idle.push(worker);
        this.#next();
      });
      this.#idle.push(worker);
    }
  }
  run(n) {
    return new Promise((resolve) => {
      this.#queue.push({ n, resolve });
      this.#next();
    });
  }
  #next() {
    if (!this.#idle.length || !this.#queue.length) return;
    const { n, resolve } = this.#queue.shift();
    const id = this.#nextId++;
    this.#jobs.set(id, resolve);
    this.#idle.pop().postMessage({ id, n });
  }
  close() {
    return Promise.all(this.#idle.map((worker) => worker.terminate()));
  }
}

const pool = new Pool(2);
console.log(await Promise.all([10, 100, 1000].map((n) => pool.run(n))));
await pool.close();
```

Output:
```text
[ 55, 5050, 500500 ]
```

Three tasks ran on two workers. The id connects an answer with its question. Two things are missing on purpose: a failed worker must reject its task and be replaced, and the queue needs a maximum length, or it grows without end under load. Packages such as `piscina` do all of that, so use one in production. A good size is the number of cores, which `os.availableParallelism()` returns, perhaps minus one for the main thread.

### Errors and the end

An uncaught error inside a worker ends only that worker. The main thread gets an `error` event, and like every `error` event it is thrown if nobody listens. The event `exit` tells you that the worker has stopped. `worker.terminate()` stops it from outside, in the middle of its work, which is a simple way to enforce a time limit.

### When not to use workers

- For **waiting**, such as queries and HTTP calls. The event loop does this without threads.
- For tiny tasks. Sending a message costs more than adding a few numbers.
- For work that must survive a restart. Then use a job queue and a separate process.
- Hashing passwords with the asynchronous `scrypt` and compressing with zlib already run in the thread pool of libuv.

| Point | Worker thread | Child process |
|---|---|---|
| Runs | JavaScript in the same process | any program |
| Memory | separate objects, can share buffers | completely separate |
| Start | faster | slower |
| A hard crash | takes down the whole process | leaves the parent alive |

### Exercise

An API has an endpoint that builds an Excel file. It takes 3 seconds of calculation, and 20 users ask for it every morning at nine. Would you start a worker for each request?

### Solution

No. Twenty workers at once compete for the cores, use a lot of memory, and none finishes early. A pool of a few workers with a queue handles them in order, and the main thread stays free. If users can wait, it is better to accept the request with 202, put a job into a queue, build the file in a separate process, and tell the user when it is ready. Then a restart loses nothing, and the same file can be built once and used by all.

### Key points

- A worker has its own engine, memory and event loop, and runs JavaScript in parallel.
- Messages are copied. An `ArrayBuffer` can be transferred, and a `SharedArrayBuffer` can be shared.
- Reuse workers in a pool, with about as many as there are cores.
- Workers are for calculation. Waiting needs no threads.

### Questions

Question: When do you use worker threads, and when the normal event loop?
Answer: The event loop is right for I/O, where the time is spent waiting. Worker threads are for calculation that would block the main thread for longer than some milliseconds, such as image work or parsing very large files.

Question: How do two threads exchange data in Node.js?
Answer: With postMessage, which copies values with the structured clone method. An ArrayBuffer can be transferred without a copy, and the sender then loses it. A SharedArrayBuffer is visible to both and needs Atomics for safe changes.

Question: What is the difference between cluster and worker_threads?
Answer: Cluster starts several processes with a copy of the server each, to serve more requests on more cores. Worker threads run inside one process and take single heavy tasks away from its main thread.

Question: Why use a pool instead of a new worker per task?
Answer: Starting a worker takes time and memory, and without a limit many parallel workers compete for the same cores. A pool reuses a fixed number of workers and lets further tasks wait in a queue.

## Real-time updates with SSE and WebSockets
With normal HTTP the server can only answer. A chat, a live score or a progress bar needs the other direction: the server has news and wants to send it. The simplest solution is **polling**, where the client asks every few seconds. It is fine when a delay is acceptable. For quick updates there are two better ways.

### Server-sent events

**Server-sent events**, or SSE, are a normal HTTP response that does not end. The server writes small text messages into it. In the browser, the built-in class `EventSource` receives them and connects again by itself after an interruption.

```javascript
import http from "node:http";
import { once } from "node:events";

const clients = new Set();
const server = http.createServer((req, res) => {
  res.writeHead(200, {
    "content-type": "text/event-stream",
    "cache-control": "no-cache",
  });
  res.write(": connected\n\n");
  clients.add(res);
  res.on("close", () => clients.delete(res));
});
function broadcast(id, event, data) {
  const text = `id: ${id}\nevent: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of clients) res.write(text);
}

server.listen(0);
await once(server, "listening");
const stop = new AbortController();
const response = await fetch(`http://localhost:${server.address().port}`, {
  signal: stop.signal,
});
const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
console.log((await reader.read()).value.trim());
broadcast(1, "price", { item: "lamp", cents: 3900 });
console.log((await reader.read()).value.trim());
stop.abort();
server.close();
```

Output:
```text
: connected
id: 1
event: price
data: {"item":"lamp","cents":3900}
```

Each message ends with an empty line. A line that starts with a colon is a comment, and sending one every 15 to 30 seconds keeps proxies from closing a silent connection. When the browser connects again, it sends the last id in the header `Last-Event-ID`, so the server can send what was missed.

SSE goes in one direction only. For news, progress and notifications that is all you need, and it works with your normal sign-in, proxies and logs.

### WebSockets

A **WebSocket** is a connection in which both sides may send at any time. It starts as an HTTP request with the header `Upgrade: websocket`. The server answers with the status 101, and from then on the connection carries small packets called **frames** instead of HTTP.

The handshake contains a small calculation. The client sends a random key, and the server must return a hash of it with a fixed text from the standard. This proves that the server really speaks WebSocket.

```javascript
import { createHash } from "node:crypto";

const GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
const accept = (key) =>
  createHash("sha1").update(key + GUID).digest("base64");

console.log(accept("dGhlIHNhbXBsZSBub25jZQ=="));
```

Output:
```text
s3pPLMBiTxaQ9kYGzzhZRbK+xOo=
```

Node.js has a WebSocket client built in, but no server. The package `ws` is the usual one:

```javascript
import { WebSocketServer, WebSocket } from "ws";

const wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 });

server.on("upgrade", async (req, socket, head) => {
  const user = await userFromCookie(req.headers.cookie).catch(() => null);
  if (!user || req.headers.origin !== "https://shop.example.com") {
    return socket.end("HTTP/1.1 401 Unauthorized\r\n\r\n");
  }
  wss.handleUpgrade(req, socket, head, (ws) => {
    ws.user = user;
    wss.emit("connection", ws, req);
  });
});

wss.on("connection", (ws) => {
  ws.on("error", (error) => logger.warn({ err: error }));
  ws.on("message", (raw) => {
    const message = parseMessage(raw); // validate, like any input
    if (!message) return ws.close(1008, "bad message");
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(JSON.stringify({ from: ws.user.name, ...message }));
      }
    }
  });
});
```

Check the sign-in **during the handshake**, before the connection exists. Check the `Origin` header too: browsers do not apply the rules of CORS to WebSockets, so any page could open one with the user's cookies.

### Problems that appear in production

- **Dead connections.** When a phone loses its network, no message says so. Send a ping every 30 seconds and end connections that did not answer the last one.
- **Reconnecting.** Connections break all the time. The client must connect again, with growing random pauses, and then ask for what it missed. A message sent during the gap is lost, unless you store messages and number them.
- **Slow receivers.** `send` has no `drain`. The unsent data piles up in `ws.bufferedAmount`. If it passes a limit, skip updates or close the connection.
- **Several processes.** Ana is connected to process 1 and Ben to process 2. Each process knows only its own connections. So publish every message through a shared channel, such as Redis pub/sub, and each process passes it on to its own clients.
- **Deployments.** Open connections do not end by themselves at a shutdown. Close them with the code 1001, and let clients return at random moments.

### Which one?

| Need | Choice |
|---|---|
| new data every minute is enough | polling |
| server sends, client listens | SSE |
| both send often: chat, games, common editing | WebSocket |

### Exercise

A dashboard shows the number of open orders to 2,000 employees. Each browser polls every 2 seconds, and the database is busy with count queries. Improve it in two steps.

### Solution

First, keep the count in memory for 2 seconds. Then the database gets one query per process and period, instead of 1,000 per second, and the clients need no change. Second, replace the polling with SSE: the server runs one query, or listens for changes, and sends the number only when it is different. WebSockets are not needed, because the browsers send nothing.

### Key points

- Polling is simple, SSE sends from server to client over normal HTTP, and WebSockets send both ways.
- A WebSocket starts as an HTTP request with an upgrade, answered with 101.
- Check the user and the origin in the handshake, and validate every message.
- Plan for dead connections, reconnecting, slow receivers and several processes.

### Questions

Question: When do you choose SSE over WebSockets?
Answer: When only the server sends. SSE is plain HTTP, works with cookies and proxies, and the browser reconnects by itself and names the last message it saw. WebSockets are worth their extra work when the client also sends often.

Question: Your chat works with one server process and loses messages with two. Why?
Answer: Each process knows only the connections that it accepted. A message from a user on the first process never reaches users on the second. A shared channel such as Redis pub/sub must pass messages between the processes.

Question: How do you detect a WebSocket client that has silently disappeared?
Answer: With heartbeats. The server sends a ping at fixed times and marks the connection when the pong arrives. A connection that did not answer since the last ping is terminated.

Question: How do you authenticate a WebSocket connection?
Answer: During the HTTP upgrade request, with the session cookie or a short-lived token, and refuse the upgrade if it fails. I also check the Origin header, because the browser allows any site to open a WebSocket to my server.

## Background jobs and queues
A user orders something. The server must store the order, send a mail, create a PDF and inform the warehouse. If it does all of this before it answers, the user waits, and one failing mail server makes ordering impossible. So store the order, answer, and do the rest later. A **job queue** is the list of this later work.

### Why not just skip the await?

`sendMail(order)` without `await` looks like background work. But the task lives only in the memory of the process. A deployment or a crash loses it, nobody tries again after an error, and 10,000 at once overload the mail service. A queue keeps jobs **outside** the process, in Redis, in a database or in a message broker. The web server is the **producer** that adds jobs. A separate process, the **worker**, takes them one by one.

### What a queue does

This small queue in memory shows the rules. A real one stores its lists outside the process.

```javascript
class Queue {
  constructor(handler, { concurrency = 1, tries = 3 }) {
    Object.assign(this, { handler, concurrency, tries });
    this.waiting = [];
    this.dead = [];
    this.running = 0;
  }
  add(job) {
    this.waiting.push({ job, attempt: 1 });
    this.#fill();
  }
  #fill() {
    while (this.running < this.concurrency && this.waiting.length) {
      this.running += 1;
      this.#work(this.waiting.shift());
    }
    if (this.running === 0) this.onIdle?.();
  }
  async #work(entry) {
    try {
      await this.handler(entry.job, entry.attempt);
    } catch (error) {
      if (entry.attempt < this.tries) {
        this.waiting.push({ ...entry, attempt: entry.attempt + 1 });
      } else {
        this.dead.push({ job: entry.job, reason: error.message });
      }
    }
    this.running -= 1;
    this.#fill();
  }
}

const queue = new Queue(async (job, attempt) => {
  if (job.to === "bad") throw new Error("address refused");
  if (job.to === "slow" && attempt === 1) throw new Error("time limit");
  console.log(`mail to ${job.to}, attempt ${attempt}`);
}, { concurrency: 2, tries: 3 });

for (const to of ["ana", "slow", "bad", "ben"]) queue.add({ to });
await new Promise((resolve) => (queue.onIdle = resolve));
console.log(queue.dead);
```

Output:
```text
mail to ana, attempt 1
mail to ben, attempt 1
mail to slow, attempt 2
[ { job: { to: 'bad' }, reason: 'address refused' } ]
```

- **Concurrency** limits how many jobs run at once, which protects the mail service.
- **Retries** repeat a failed job. Real queues wait longer after each failure.
- After the last try, the job moves to a **dead letter** list. A person looks at it, repairs the cause and starts it again. Without such a list, failures disappear.

### Jobs may run twice

A worker takes a job, sends the mail, and crashes before it can say "done". The queue cannot know that the mail went out, so it gives the job to another worker. This is **at-least-once** delivery, and practically all queues work this way. So write handlers that may run twice without harm. They are **idempotent**.

```javascript
const sent = new Set();
let mails = 0;

async function sendReceipt({ orderId }) {
  const key = `receipt:${orderId}`;
  if (sent.has(key)) return "skipped";
  mails += 1;
  sent.add(key);
  return "sent";
}
console.log(await sendReceipt({ orderId: 7 }));
console.log(await sendReceipt({ orderId: 7 }), mails);
```

Output:
```text
sent
skipped 1
```

In production, the set is a table with a unique key. A tiny gap remains between sending and remembering, so pass the key on to the other service too, if it accepts an idempotency key.

Put only an id into the job, not the whole order. The worker loads the present state from the database. A job with a copy of the data may work with old values an hour later.

### The gap between database and queue

```javascript
await orders.save(order);
await queue.add({ orderId: order.id });
```

If the process dies between the lines, the order exists, but no job does. If you swap them, a job may exist for an order that was never saved. The **outbox pattern** closes the gap. In the same transaction as the order, you insert a row into an `outbox` table. A small process reads this table, adds the jobs to the queue and marks the rows as done. It may add one twice, but the handlers are idempotent. If you keep the queue itself in the same database, the problem disappears, because one transaction covers both.

### Tools

`BullMQ` uses Redis and is common with Node.js. `pg-boss` uses PostgreSQL. Brokers such as RabbitMQ or a cloud queue connect systems in different languages. A worker with BullMQ looks like this:

```javascript
import { Queue, Worker } from "bullmq";

const connection = { host: "localhost", port: 6379 };
const mails = new Queue("mails", { connection });
await mails.add("receipt", { orderId: 7 }, {
  attempts: 5,
  backoff: { type: "exponential", delay: 1000 },
});

new Worker("mails", async (job) => sendReceipt(job.data), {
  connection, concurrency: 5,
});
```

### Work at fixed times

A nightly report is a job that a clock adds. Do not use `setInterval` in the web server. With four processes the report is sent four times, and with a restart at the wrong moment not at all. Let one scheduler add the job, such as the cron of the operating system, of Kubernetes, or the repeat function of the queue.

### Telling the user

Answer the first request with **202 Accepted** and the address of a status: `{ "status": "/exports/91" }`. The client polls it or gets a message over SSE. Watch the queue in production: the number of waiting jobs, the age of the oldest one, and the number of failures. A growing age means that the workers are too slow.

### Exercise

A job "charge the customer, then set the order to paid" is repeated after a crash. Say what can go wrong, and how you prevent it.

### Solution

If the crash came after the charge and before the update, the repeat charges the customer a second time. Send an idempotency key with the charge that is always the same for this order, such as `charge-order-7`. The payment service recognizes it and returns the first result. At the start, the job also checks whether the order is already paid. That check alone is not enough, because the crash happened before the update.

### Key points

- Move slow and unreliable work out of the request into a queue that lives outside the process.
- Limit concurrency, retry with pauses, and keep failed jobs in a dead letter list.
- Jobs can run more than once, so handlers must be idempotent.
- The outbox pattern stores the event in the same transaction as the data.
- Run scheduled work from one place, not in every web process.

### Questions

Question: Why is it risky to start background work in a request without a queue?
Answer: The work exists only in the memory of the process. A crash or a deployment loses it, errors are not retried, and there is no limit when many requests come. A queue stores the job, repeats it and controls how many run at once.

Question: What does at-least-once delivery mean for your code?
Answer: A job can be delivered again if the worker fails before it confirms it. The handler must give the same result when it runs twice, for example by recording a unique key or by checking the state before acting.

Question: What is the outbox pattern?
Answer: Instead of writing to the database and then to a queue, you write the data and an outbox row in one transaction. A separate process moves the rows to the queue. So an event exists exactly when the data was saved.

Question: Users wait 30 seconds for a PDF and the request sometimes times out. How do you redesign it?
Answer: The endpoint stores a job, answers with 202 and a status address, and returns at once. A worker creates the PDF and saves it. The client polls the status or gets a push message, and then downloads the file.
