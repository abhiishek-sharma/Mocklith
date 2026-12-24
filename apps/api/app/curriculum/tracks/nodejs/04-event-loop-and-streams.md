---
title: The event loop and streams
level: intermediate
---

## The phases of the event loop
You know that Node.js runs one piece of JavaScript at a time and does the waiting elsewhere. The **event loop** decides which callback runs next. When you know its order, you can explain surprising output, and you can say why one kind of code makes a server slow.

### One turn of the loop

First, Node.js runs your main file to the end. Then the loop starts. Each turn passes through several **phases**, and each phase has its own queue of callbacks.

| Phase | What runs there |
|---|---|
| timers | callbacks of `setTimeout` and `setInterval` whose time has come |
| pending callbacks | a few delayed system callbacks, such as some network errors |
| poll | most I/O callbacks: data from files and sockets, new connections |
| check | callbacks of `setImmediate` |
| close callbacks | `close` events of sockets that were ended abruptly |

In the **poll** phase the loop also waits. If nothing else is due, the process sleeps there and uses no processor time until a file, a socket or a timer has something to do. When no work of any kind is left, the loop ends, and so does the program.

### Microtasks run in between

Two more queues do not belong to a phase. The **nextTick queue** holds callbacks of `process.nextTick`. The **microtask queue** holds the continuations of promises, which includes the code after an `await`. After **each** callback, Node.js empties both queues completely before it takes the next callback: first nextTick, then promises.

```javascript
import { readFile } from "node:fs";

readFile(import.meta.filename, () => {
  console.log("1 file callback");
  setTimeout(() => console.log("6 timer"), 0);
  setImmediate(() => {
    console.log("4 immediate");
    process.nextTick(() => console.log("5 nextTick of the immediate"));
  });
  Promise.resolve().then(() => console.log("3 promise"));
  process.nextTick(() => console.log("2 nextTick"));
});
```

Output:
```text
1 file callback
2 nextTick
3 promise
4 immediate
5 nextTick of the immediate
6 timer
```

Follow it through. The file callback runs in the poll phase. When it ends, the nextTick queue and then the promises run. After poll comes check, so the immediate runs. The timer must wait for the next turn, because the timers phase has already passed.

### setTimeout with 0 against setImmediate

Inside an I/O callback, `setImmediate` always comes first, for the reason you have just seen. In the main file, the order is not fixed. A delay of 0 is raised to 1 millisecond. If the start of the loop took longer than that, the timer runs first, otherwise the immediate. When an interviewer asks for this order, the right answer is "it is not guaranteed".

A timer is never exact. `setTimeout(fn, 100)` means "not before 100 milliseconds". If other code keeps the thread busy, it runs later.

### A detail of ES modules

At the top level of an ES module, the order of the first two queues seems reversed.

```javascript
process.nextTick(() => console.log("nextTick"));
Promise.resolve().then(() => console.log("promise"));
console.log("main");
```

Output:
```text
main
promise
nextTick
```

An ES module is itself run from within a promise job. So Node.js is already emptying the microtask queue, and it finishes that queue first. In a CommonJS file, the same three lines print `main`, `nextTick`, `promise`. Inside functions called by the loop, nextTick comes first in both.

### Starving the loop

Because both queues are emptied completely, a callback that always adds another one blocks everything else.

```javascript
let rounds = 0;
let timerRan = false;
setTimeout(() => (timerRan = true), 0);

function again(schedule) {
  rounds += 1;
  if (rounds < 20_000) return schedule(() => again(schedule));
  console.log(rounds, "rounds, did the timer run?", timerRan);
  rounds = 0;
  if (schedule !== setImmediate) again(setImmediate);
}
again(process.nextTick);
```

Output:
```text
20000 rounds, did the timer run? false
20000 rounds, did the timer run? true
```

With `nextTick`, twenty thousand rounds passed, and the timer had no chance. With `setImmediate`, each round is a new turn of the loop, so the timer and all I/O get their turn. When you split long work into pieces, continue with `setImmediate`.

> `process.nextTick` has few good uses in your own code. One is to emit an event after a constructor has returned, so that the caller has time to add a listener. `queueMicrotask` is the standard function for most other cases.

### Exercise

Predict the output of this CommonJS or ES module code, where `file` is a path that exists, then check it.

```javascript
readFile(file, async () => {
  console.log("A");
  setImmediate(() => console.log("B"));
  await null;
  console.log("C");
  process.nextTick(() => console.log("D"));
  await null;
  console.log("E");
});
```

### Solution

```javascript
import { readFile } from "node:fs";

readFile(import.meta.filename, async () => {
  console.log("A");
  setImmediate(() => console.log("B"));
  await null;
  console.log("C");
  process.nextTick(() => console.log("D"));
  await null;
  console.log("E");
});
```

Output:
```text
A
C
E
D
B
```

`await` continues in the microtask queue. When C is printed, Node.js is emptying that queue, so E, which is also a microtask, comes before the nextTick callback D. The immediate must wait until both queues are empty.

### Key points

- The order of phases is timers, pending callbacks, poll, check, close callbacks.
- After every callback, first the nextTick queue and then the promise queue is emptied.
- In an I/O callback, `setImmediate` runs before `setTimeout(fn, 0)`. In the main file the order is not guaranteed.
- Recursive `nextTick` or promise chains can starve the loop. `setImmediate` does not.

### Questions

Question: Explain the phases of the Node.js event loop.
Answer: Timers runs due setTimeout and setInterval callbacks. Poll runs most I/O callbacks and waits for new ones. Check runs setImmediate callbacks, and close callbacks handles closed sockets. After each single callback, the nextTick queue and then the promise microtasks are emptied.

Question: What is the difference between process.nextTick, setImmediate and setTimeout with 0?
Answer: nextTick runs right after the current callback, before promises and before the loop goes on. setImmediate runs in the check phase, after I/O. setTimeout with 0 runs in the timers phase after at least one millisecond.

Question: In which order do setTimeout(fn, 0) and setImmediate(fn) run?
Answer: From the main file the order is not guaranteed, because it depends on whether a millisecond has passed when the loop starts. Inside an I/O callback, the immediate always runs first, because check follows poll.

Question: How can code without any loop or heavy calculation still block all I/O?
Answer: By adding a new nextTick callback or microtask from within each one. Node.js empties these queues before it continues, so the loop never reaches the poll phase.

## The thread pool and what blocks a server
"Node.js has one thread" is only half true. Your JavaScript runs on one thread. Around it there are others, and knowing which work goes where explains many performance problems.

### Who does the waiting

- **Network I/O** needs no extra thread. The operating system watches thousands of sockets and tells libuv which ones have data.
- **File I/O** has no equally good support in all systems. So libuv gives file calls to a small group of threads, the **thread pool**. A thread waits there, and your code does not.
- **Your own JavaScript** stays on the main thread. So does the garbage collector in part.

The thread pool has **4 threads** by default. These jobs use it:

| Job | Examples |
|---|---|
| file calls | `readFile`, `stat`, and most of the others |
| slow cryptography | `crypto.scrypt`, `crypto.pbkdf2`, `randomBytes` with a callback |
| compression | `zlib.gzip` with a callback, zlib streams |
| name lookups | `dns.lookup`, which `http` and `fetch` use for host names |

### When the pool is full

If five password hashes start at once, four run and one waits. Worse, a file read that comes sixth waits too, although the disk has nothing to do. The symptom is strange: file calls and new connections by name are slow, while the processor is only partly busy.

You can make the pool larger with the environment variable `UV_THREADPOOL_SIZE`, which must be set before the program starts. More threads than processor cores do not help with calculation, but they do help when the threads mostly wait for a slow network disk. Another cure is to limit how many hashes run at the same time.

### What blocks the main thread

Anything that calculates for long in your own code, or in a function that ends in `Sync`, blocks everyone. This program shows it. A timer should fire after 5 milliseconds.

```javascript
import { pbkdf2Sync, pbkdf2 } from "node:crypto";
import { promisify } from "node:util";

const options = ["secret", "salt", 400_000, 32, "sha256"];

async function timerDelay(work) {
  const start = performance.now();
  const timer = new Promise((resolve) => {
    setTimeout(() => resolve(performance.now() - start), 5);
  });
  await work();
  return timer;
}

const blocked = await timerDelay(async () => pbkdf2Sync(...options));
const free = await timerDelay(() => promisify(pbkdf2)(...options));
console.log("async version delays the timer less:", free < blocked);
```

Output:
```text
async version delays the timer less: true
```

The synchronous version also stands in an `async` function, and this does not help at all. `async` changes how you wait for a result, not where the calculation happens. The second version runs in the thread pool, so the timer is on time.

Common causes of a blocked loop in real servers:

- `JSON.parse` or `JSON.stringify` on many megabytes.
- Sorting or grouping large arrays that the database could have sorted.
- Synchronous calls: `readFileSync`, `execSync`, `scryptSync`.
- A **regular expression** that tries a huge number of combinations. With `/^(a+)+$/` and thirty letters `a` followed by `!`, the engine may need many seconds. If users can send such text, this is an attack, named **ReDoS**.
- A template or a loop that is harmless with 10 rows and slow with 100,000.

### Splitting work into slices

Sometimes the calculation must stay on the main thread. Then do a part, let the loop take a turn, and go on.

```javascript
import { setImmediate as nextTurn } from "node:timers/promises";

async function sumSlowly(numbers, sliceSize = 1000) {
  let total = 0;
  for (let i = 0; i < numbers.length; i += sliceSize) {
    for (const n of numbers.slice(i, i + sliceSize)) total += n;
    await nextTurn();
  }
  return total;
}

let otherWork = 0;
const timer = setInterval(() => (otherWork += 1), 1);
const numbers = Array.from({ length: 200_000 }, (_, i) => i);
console.log(await sumSlowly(numbers));
clearInterval(timer);
console.log("others could run:", otherWork > 0);
```

Output:
```text
19999900000
others could run: true
```

The total work is a little longer, but no other request waits for more than one slice. For calculations of seconds, use a worker thread or another process instead. Those come in a later chapter.

### Measuring it

Do not wait for complaints. The **event loop delay** says how late callbacks run. `monitorEventLoopDelay` from `node:perf_hooks` collects it. In a healthy server the 99th percentile is a few milliseconds above its resolution. If it rises to hundreds, something blocks.

```javascript
import { monitorEventLoopDelay } from "node:perf_hooks";

const delay = monitorEventLoopDelay({ resolution: 20 });
delay.enable();
setInterval(() => {
  console.log("p99 in ms:", delay.percentile(99) / 1e6);
  delay.reset();
}, 10_000).unref();
```

The values are in nanoseconds, so the division gives milliseconds.

### Exercise

A login endpoint calls `scrypt` with a callback. Under load, logins become slow, which is expected. But why does an endpoint that reads a small file also become slow, while an endpoint that only asks the database does not?

### Solution

Both `scrypt` and file reads use the thread pool of four threads. While four hashes run, the file read waits in the queue for a free thread. The database connection is a network socket, which the operating system watches without the pool, so it is not affected. You can limit how many hashes run at the same time, raise `UV_THREADPOOL_SIZE` if there are free cores, or keep the small file in memory.

### Key points

- JavaScript runs on one thread, network waiting is done by the operating system, and file calls, slow crypto, zlib and `dns.lookup` use a pool of 4 threads.
- `async` does not move calculation off the main thread.
- A full pool makes unrelated file calls and name lookups slow.
- Split long work with `setImmediate`, or move it to a worker.
- Watch the event loop delay in production.

### Questions

Question: Is Node.js single-threaded?
Answer: Your JavaScript runs on one main thread. libuv has a pool of four threads for file calls, some cryptography, compression and dns.lookup, and V8 has helper threads for garbage collection and compilation. You can also start worker threads for your own calculations.

Question: Does a database query over the network use the libuv thread pool?
Answer: Normally not. A driver written in JavaScript uses a socket, and the operating system reports when data has arrived. Only the lookup of the host name may use the pool, when the connection is opened.

Question: You marked a slow function as async and the server is still blocked. Why?
Answer: async only lets the function wait for promises without blocking. Pure calculation still runs on the main thread. It must be split into slices or moved to a worker thread or another process.

Question: What is ReDoS, and how do you prevent it?
Answer: A denial of service through a regular expression that takes extremely long for certain inputs, because it tries very many combinations. While it runs, the main thread is blocked. Avoid nested repeats in patterns, limit the input length, or use an engine without backtracking.

## Reading data as a stream
A log file has 5 GB, and you must count the errors in it. `readFile` would need 5 GB of memory, and Node.js cannot even put a text of that size in one string. A **stream** delivers the data in small pieces, one after the other. You handle a piece, forget it, and take the next. Memory use stays small, whatever the size of the file.

You have already used streams: the `req` of a server is a **readable stream**, a source of data. So are files opened for reading, incoming sockets and the output of other programs.

### Reading with for await

```javascript
import { createReadStream } from "node:fs";
import { writeFile, rm } from "node:fs/promises";

await writeFile("big.txt", "x".repeat(150_000));

const sizes = [];
for await (const chunk of createReadStream("big.txt")) {
  sizes.push(chunk.length);
}
console.log(sizes);
await rm("big.txt");
```

Output:
```text
[ 65536, 65536, 18928 ]
```

Each piece is a `Buffer` of up to 64 KiB. The loop asks for the next chunk only when the body has finished, so a slow body slows the reading down, and nothing piles up. If the stream fails, for example because the file does not exist, the loop throws, and `try` and `catch` work as usual. If you leave the loop with `break`, the stream is closed for you.

The chunk size is only a detail of the transport. **A chunk is not a line, a record or a message.** Any logic that assumes this works in small tests and fails with real data.

### Reading line by line

Because lines can be cut between two chunks, something must keep the unfinished rest. The module `node:readline` does this.

```javascript
import { createInterface } from "node:readline";
import { Readable } from "node:stream";

const log = Readable.from(["INFO start\nERR", "OR disk full\nINFO", " end\n"]);

let number = 0;
for await (const line of createInterface({ input: log, crlfDelay: Infinity })) {
  number += 1;
  if (line.startsWith("ERROR")) console.log(`line ${number}: ${line}`);
}
```

Output:
```text
line 2: ERROR disk full
```

The word ERROR was split over two chunks, and it was found all the same. `crlfDelay: Infinity` makes sure that the Windows line ending, which has two characters, counts as one line break.

### The older style with events

Before `for await` existed, streams were read with events, and you will find this in many projects.

| Event | When |
|---|---|
| `data` | a chunk is there |
| `end` | all data was read |
| `error` | reading failed |
| `close` | the stream and its file or socket are closed |

A new stream is **paused**. Adding a `data` listener makes it **flowing**, and from then on it sends chunks as fast as it can. `pause()` and `resume()` control it. If you listen to `data`, you must also listen to `error`, because an error without a listener ends the process. `for await` takes care of all this, so prefer it.

### Making your own source

`Readable.from` turns any iterable or async generator into a stream. This is the simplest way to stream things that are not bytes, such as rows from a paged API.

```javascript
import { Readable } from "node:stream";

async function fetchPage(page) {
  const pages = [["Ana", "Ben"], ["Cid"], []];
  return pages[page];
}

async function* allUsers() {
  for (let page = 0; ; page++) {
    const users = await fetchPage(page);
    if (users.length === 0) return;
    yield* users;
  }
}

const stream = Readable.from(allUsers());
console.log(stream.readableObjectMode);
console.log(await stream.map((name) => name.toUpperCase()).toArray());
```

Output:
```text
true
[ 'ANA', 'BEN', 'CID' ]
```

Normal streams carry bytes or text. In **object mode**, each chunk is one JavaScript value. `Readable.from` uses object mode. The generator loads the next page only when someone has taken the users of the last one.

Current Node.js versions also have methods such as `map`, `filter`, `take` and `toArray` on readable streams. `toArray` collects everything in memory, so use it only for small results.

### The internal buffer

A readable stream reads a little ahead and keeps the data in an internal buffer, so that the next chunk is ready when you ask. The option `highWaterMark` says how much it should hold: bytes for normal streams, and a number of objects in object mode. When the buffer is full, the stream stops reading from its source. It is a target and not a hard limit.

A stream can be read once. When it is at its end, create a new one to read the data again.

### Exercise

Write `countLines(stream)` without `readline`. It counts the line breaks in a stream of buffers. Do not convert the data to text.

### Solution

```javascript
import { Readable } from "node:stream";

async function countLines(stream) {
  let count = 0;
  for await (const chunk of stream) {
    for (const byte of chunk) if (byte === 10) count += 1;
  }
  return count;
}

const parts = ["one\ntw", "o\n", "three\n"].map((text) => Buffer.from(text));
console.log(await countLines(Readable.from(parts)));
```

Output:
```text
3
```

The line break is the byte 10. In UTF-8, no part of a longer character has this value, so counting bytes is safe, and there is no decoding to pay for. Cut lines do not matter, because only the breaks are counted.

### Key points

- A stream handles data in pieces, so memory use does not grow with the size of the data.
- Read with `for await`. It waits for your code, throws on errors and closes the stream.
- A chunk can end anywhere, also in the middle of a line or a character.
- `Readable.from` makes a stream from an iterable or a generator, in object mode.
- A stream can be read only once.

### Questions

Question: Why use a stream instead of readFile?
Answer: readFile holds the whole file in memory, which fails for large files and for many users at once. A stream holds only small chunks, and work can start with the first chunk instead of after the last.

Question: Your parser works in tests but loses some records with real network data. What is the likely cause?
Answer: It assumes that each chunk contains whole records. Data can be cut at any byte, so a record may be spread over two chunks. Keep the unfinished rest and put it before the next chunk, or use readline for lines.

Question: What does object mode mean?
Answer: The stream carries JavaScript values instead of bytes or text. Each chunk is one value, and highWaterMark counts objects instead of bytes.

Question: What is the difference between the events end and close on a readable stream?
Answer: end means that all data was read. close means that the stream and its resource, such as the file, are closed. After an error, close comes without end.

## Writing data and backpressure
A **writable stream** is a place that takes data: a file, the response of a server, a socket. Reading fast and writing slowly is normal. A disk delivers hundreds of megabytes per second, and a phone on a bad network takes one. Something must hold the difference, and this is where many programs run out of memory.

### Writing and ending

```javascript
import { createWriteStream } from "node:fs";
import { readFile, rm } from "node:fs/promises";
import { finished } from "node:stream/promises";

const file = createWriteStream("report.csv");
file.write("item,price\n");
file.write("lamp,40\n");
file.end("desk,90\n");
await finished(file);

console.log(await readFile("report.csv", "utf8"));
await rm("report.csv");
```

Output:
```text
item,price
lamp,40
desk,90
```

`write` hands over a chunk and returns at once. `end` says that nothing more comes, and it can take a last chunk. The event `finish` follows when all data has been handed over. `finished` gives you a promise for this moment, and it rejects when the stream fails. Without `end`, the file stays open, and an HTTP response never completes.

### What write returns

`write` does not wait for the disk. It puts the chunk in the stream's internal buffer. If the buffer holds more than `highWaterMark`, 16 KiB by default in many releases and 64 KiB in newer ones, `write` returns **false**. This is not an error. The chunk was accepted. It is a request: please stop until I am ready again. The stream says so with the event `drain`.

This signal from a slow receiver back to a fast source is called **backpressure**. Here is a slow receiver that shows what happens when you ignore it.

```javascript
import { Writable } from "node:stream";
import { once } from "node:events";

function slowReceiver() {
  return new Writable({
    highWaterMark: 100,
    write(chunk, encoding, done) {
      setTimeout(done, 1);
    },
  });
}

async function send(count, { polite }) {
  const out = slowReceiver();
  let most = 0;
  for (let i = 0; i < count; i++) {
    const goOn = out.write(Buffer.alloc(50));
    most = Math.max(most, out.writableLength);
    if (!goOn && polite) await once(out, "drain");
  }
  out.end();
  return most;
}

console.log("ignoring the signal:", await send(200, { polite: false }));
console.log("waiting for drain:", await send(200, { polite: true }));
```

Output:
```text
ignoring the signal: 10000
waiting for drain: 100
```

`writableLength` is the number of waiting bytes. The first loop put all 10,000 bytes into memory. With a real export of 3 GB, it would have been 3 GB for each user. The second loop never had more than 100 bytes waiting. Both sent the same data.

You can also see how to build a receiver. The function `write` in the options gets each chunk and calls `done` when it has been handled. Until then the next chunk waits.

### Mistakes with await

This loop looks right but is not:

```javascript
for (const row of rows) {
  await response.write(toCsv(row));
}
```

`write` returns `true` or `false`, not a promise. `await true` continues at once, so nothing waits for the slow receiver. Check the result and wait for `drain`, or let `pipeline` do the whole work, which is the topic of the next lesson.

### When the receiver goes away

A user starts a download and closes the browser. Then `drain` never comes, and a loop that waits for it would hang forever and hold its memory. The response emits `close` in this case. `once(out, "drain")` rejects when the stream emits an `error`, but a client that leaves may cause only a `close`. A safe loop waits for whichever comes first:

```javascript
import { once } from "node:events";

async function writeAll(rows, out) {
  const stop = new AbortController();
  const onClose = () => stop.abort();
  out.once("close", onClose);
  try {
    for (const row of rows) {
      if (out.destroyed) return false;
      if (!out.write(row)) await once(out, "drain", { signal: stop.signal });
    }
    out.end();
    return true;
  } catch (error) {
    if (error.name === "AbortError") return false;
    throw error;
  } finally {
    out.off("close", onClose);
  }
}
```

This is a lot of care for one loop. It shows you why the next lesson recommends `pipeline`, which handles closing, errors and backpressure together.

### Streams that do both

A **duplex** stream is readable and writable, with two separate sides. A network socket is the usual example: what you write goes to the other side, and what you read comes from there. A **transform** stream is a duplex stream whose output is made from its input, such as compression.

### Exercise

An endpoint exports 500,000 orders with this code, and the memory of the server jumps by a gigabyte per download. Explain why and correct the loop.

```javascript
for await (const order of findOrders()) {
  res.write(JSON.stringify(order) + "\n");
}
res.end();
```

### Solution

The database delivers faster than the client's network takes the data. The return value of `write` is ignored, so the waiting lines pile up in the buffer of `res`. The smallest correction respects the signal:

```javascript
for await (const order of findOrders()) {
  if (!res.write(JSON.stringify(order) + "\n")) await once(res, "drain");
}
res.end();
```

While the loop waits, `for await` asks for no more orders, so the pressure reaches the database query as well. In production, use `pipeline` instead, because this version hangs when the client disconnects.

### Key points

- `write` returns false when the buffer is full. Stop then, and go on after `drain`.
- Ignoring this signal does not lose data. It fills the memory.
- `await stream.write(...)` waits for nothing, because `write` returns no promise.
- Always call `end`, and listen for errors.
- A receiver can go away. Then `drain` never comes.

### Questions

Question: What is backpressure?
Answer: It is the signal from a slow receiver to a fast source to stop sending for a while. In Node.js, write returns false when the internal buffer is full, and the drain event says that writing may go on.

Question: What happens to the data when write returns false and you keep writing?
Answer: Nothing is lost. Every chunk is added to the internal buffer, which has no hard limit. The memory of the process grows, garbage collection gets slower, and in the end the process can run out of memory.

Question: What is the difference between duplex and transform streams?
Answer: Both can be read and written. In a duplex stream the two sides are independent, as in a socket. In a transform stream the output is computed from the input, as in compression.

Question: Why is await res.write(chunk) not a solution for backpressure?
Answer: write returns a boolean, and awaiting a boolean continues at once. You must check for false and wait for the drain event, or use pipeline.

## Pipelines and transform streams
Most stream work has the same shape: take data from a source, change it on the way, and send it to a receiver. `pipeline` connects the parts and takes care of all the problems from the last lesson.

### Connecting streams

```javascript
import { createReadStream, createWriteStream } from "node:fs";
import { writeFile, readFile, rm, stat } from "node:fs/promises";
import { pipeline } from "node:stream/promises";
import { createGzip, gunzipSync } from "node:zlib";

await writeFile("access.log", "GET /health 200\n".repeat(5000));
await pipeline(
  createReadStream("access.log"),
  createGzip(),
  createWriteStream("access.log.gz"),
);

const { size } = await stat("access.log.gz");
console.log("80000 bytes became less than 1000:", size < 1000);
console.log(gunzipSync(await readFile("access.log.gz")).length);
await Promise.all([rm("access.log"), rm("access.log.gz")]);
```

Output:
```text
80000 bytes became less than 1000: true
80000
```

`pipeline` does four things:

1. It moves each chunk through all parts and respects backpressure between them.
2. It ends the last stream when the source is finished.
3. When any part fails, it closes **all** of them.
4. Its promise resolves at the end and rejects with the first error.

The older method `source.pipe(target)` does only the first two. If the client of a download disconnects, a source connected with `pipe` stays open, with its file. After some thousand lost downloads, the process has no free file handles. So use `pipeline` for new code.

### Writing a transform

The shortest way to change data is an **async generator** as a middle part. It receives the stream before it and yields what goes on. This one turns lines of CSV into JSON, one object per line. This format is often called **NDJSON**.

```javascript
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

async function* toLines(source) {
  let rest = "";
  for await (const chunk of source) {
    const lines = (rest + chunk).split("\n");
    rest = lines.pop();
    yield* lines;
  }
  if (rest) yield rest;
}

async function* csvToJson(lines) {
  let names;
  for await (const line of lines) {
    const cells = line.split(",");
    if (!names) names = cells;
    else {
      const pairs = names.map((name, i) => [name, cells[i]]);
      yield JSON.stringify(Object.fromEntries(pairs)) + "\n";
    }
  }
}

const source = Readable.from(["item,pri", "ce\nlamp,40\nde", "sk,90"]);
await pipeline(source, toLines, csvToJson, process.stdout, { end: false });
```

Output:
```text
{"item":"lamp","price":"40"}
{"item":"desk","price":"90"}
```

`toLines` keeps the part after the last line break in `rest`, because it may be incomplete. `{ end: false }` prevents `pipeline` from closing the standard output of the program. The split at commas is enough for this example. Real CSV can have commas inside quotes, so use a tested parser there. For input as bytes, call `setEncoding("utf8")` on the source first, so that no character is cut.

### The class Transform

The same can be done with the class `Transform`. You need it when you want a stream object to pass around, or to use in code with events.

```javascript
import { Transform, Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

class ByteCounter extends Transform {
  bytes = 0;
  _transform(chunk, encoding, done) {
    this.bytes += chunk.length;
    done(null, chunk);
  }
  _flush(done) {
    this.push("[end]");
    done();
  }
}

const counter = new ByteCounter();
const parts = [Buffer.from("hello "), Buffer.from("world")];
let text = "";
await pipeline(Readable.from(parts), counter, async (stream) => {
  for await (const chunk of stream) text += chunk;
});
console.log(text, counter.bytes);
```

Output:
```text
hello world[end] 11
```

`_transform` runs per chunk. Call `done(error)` to fail, or `done(null, result)` to pass something on. `_flush` runs once at the end, for data that you still hold. You also see that the last part of a pipeline may be an async function that uses up the stream.

### A download that behaves well

This handler sends a compressed export. `findOrders` stands for a database query that delivers rows one by one.

```javascript
async function exportOrders(req, res) {
  res.writeHead(200, {
    "content-type": "application/x-ndjson",
    "content-encoding": "gzip",
  });
  try {
    await pipeline(findOrders(), toNdjson, createGzip(), res);
  } catch (error) {
    if (error.code !== "ERR_STREAM_PREMATURE_CLOSE") logger.error(error);
  }
}
```

If the user leaves, `res` closes, and `pipeline` ends the compression and the query. The error `ERR_STREAM_PREMATURE_CLOSE` reports exactly this, and it is no reason for an alarm. If the query fails in the middle, the status 200 has been sent already and cannot be changed. The connection is cut, so the client notices that the file is incomplete.

### Two kinds of streams

The browser has its own stream classes, `ReadableStream` and `WritableStream`, called **web streams**. `fetch` uses them, so `response.body` is a web stream. `Readable.fromWeb(response.body)` turns it into a Node.js stream, and `Readable.toWeb` does the reverse. Both kinds work with `for await`.

### When not to use streams

Streams cost some thought and make errors harder to handle. For a JSON body of 20 KB, or a query with 50 rows, plain values are simpler and just as fast. Use streams when the data is large, when its size is unknown, or when the receiver should see the first part early.

### Exercise

Write a transform as an async generator, `limitBytes(max)`, that passes chunks on and throws an error as soon as more than `max` bytes have come. Use it in a pipeline.

### Solution

```javascript
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

function limitBytes(max) {
  return async function* (source) {
    let total = 0;
    for await (const chunk of source) {
      total += chunk.length;
      if (total > max) throw new Error(`More than ${max} bytes`);
      yield chunk;
    }
  };
}

const upload = () => Readable.from([Buffer.alloc(60), Buffer.alloc(60)]);
const ignore = async (stream) => { for await (const chunk of stream); };

await pipeline(upload(), limitBytes(200), ignore);
console.log("small enough");
await pipeline(upload(), limitBytes(100), ignore).catch((error) => {
  console.log(error.message);
});
```

Output:
```text
small enough
More than 100 bytes
```

A function returns the generator function, so the limit can be chosen per use. When the generator throws, `pipeline` closes the source, so the rest of the upload is not read.

### Key points

- `pipeline` handles backpressure, errors and closing for all parts. `pipe` does not close the others on an error.
- An async generator is the shortest transform. The class `Transform` has `_transform` and `_flush`.
- Keep incomplete data between chunks and handle the rest at the end.
- After the headers are sent, an error can only cut the connection.
- Small data does not need streams.

### Questions

Question: What is the difference between pipe and pipeline?
Answer: Both move data and respect backpressure. pipeline also forwards errors, closes all streams when one fails or closes early, and reports the end through a promise or callback. With pipe, a failed target leaves the source open, which leaks files and memory.

Question: How do you compress a large file without loading it into memory?
Answer: Create a read stream, a gzip transform and a write stream, and connect them with pipeline. Only small chunks are in memory at any time, and an error in one part closes the others.

Question: An error happens in the middle of a streamed response. Can you still send status 500?
Answer: No. The status and headers were sent before the first chunk. You can only end the connection abruptly, so that the client sees an incomplete response, and log the error. If that is not acceptable, collect the result first.

Question: What does _flush do in a Transform?
Answer: It runs after the last chunk and before the end. There the transform passes on data that it still holds, such as the last line without a line break.
