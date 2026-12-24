---
title: Interview preparation
level: advanced
---

## Output puzzles and coding tasks
Interviews about Node.js usually have three parts: questions about how it works, a program whose output you predict or whose mistake you find, and a small coding task or a design discussion. This lesson trains the second part. The next one trains the discussion.

### A method for output questions

Do not guess. Go through the program with four lists on paper: the normal code, the nextTick queue, the promise queue, and the callbacks for later phases.

1. Run all normal code from top to bottom. An `async` function runs at once until its first `await`.
2. Write each scheduled callback into its list.
3. When the normal code is done, empty the nextTick queue, then the promise queue, and repeat until both are empty. In the main file of an ES module, the promises come first.
4. Then go to timers, I/O, immediates, and repeat step 3 after each callback.

Try this one before you read the output. It starts inside a file callback, so the module detail does not matter.

```javascript
import { readFile } from "node:fs";

async function step(name) {
  console.log(name, "start");
  await null;
  console.log(name, "end");
}

readFile(import.meta.filename, () => {
  setTimeout(() => console.log("timeout"), 0);
  setImmediate(() => console.log("immediate"));
  step("a");
  process.nextTick(() => console.log("tick"));
  step("b");
  console.log("callback done");
});
```

Output:
```text
a start
b start
callback done
tick
a end
b end
immediate
timeout
```

"a start" and "b start" are normal code. The rest of both functions waits in the promise queue, behind the nextTick queue. The check phase follows the poll phase, so the immediate is before the timer.

### Errors that escape

The second favorite is error handling. Which of these errors is caught?

```javascript
import { EventEmitter } from "node:events";

process.on("uncaughtException", (error) => {
  console.log("not caught:", error.message);
});

const attempt = async (name, work) => {
  try {
    await work();
    console.log(name, "no error seen");
  } catch (error) {
    console.log(name, "caught", error.message);
  }
};

await attempt("throw", async () => { throw new Error("1"); });
await attempt("timer", async () => {
  setTimeout(() => { throw new Error("2"); }, 0);
});
await attempt("no await", async () => {
  Promise.reject(new Error("3"));
});
await attempt("event", async () => {
  new EventEmitter().emit("error", new Error("4"));
});
```

Output:
```text
throw caught 1
timer no error seen
no await no error seen
event caught 4
not caught: 3
not caught: 2
```

The callback of the timer runs after `try` has ended, on an empty stack. The rejected promise in the third case was neither awaited nor returned, so nobody handles it. `emit` is synchronous, so its error is thrown inside `try`. The rule behind all four: `try` catches what happens in its block and in what the block awaits.

### Coding task: run many jobs with a limit

This is asked more often than any other task, because it is useful and shows whether you understand promises. Process a list, with at most `limit` jobs at the same time, and return the results in order.

```javascript
import { setTimeout as sleep } from "node:timers/promises";

async function mapLimit(items, limit, work) {
  const results = new Array(items.length);
  let next = 0;
  async function runner() {
    while (next < items.length) {
      const index = next++;
      results[index] = await work(items[index], index);
    }
  }
  const count = Math.min(limit, items.length);
  await Promise.all(Array.from({ length: count }, runner));
  return results;
}

let active = 0;
let most = 0;
const doubled = await mapLimit([30, 10, 20, 5], 2, async (ms) => {
  most = Math.max(most, (active += 1));
  await sleep(ms);
  active -= 1;
  return ms * 2;
});
console.log(doubled, "at most", most);
```

Output:
```text
[ 60, 20, 40, 10 ] at most 2
```

Two runners share the counter `next`. No lock is needed, because nothing can run between reading and increasing it. When a job fails, `Promise.all` rejects, but the other runners go on with new items. Say this in the interview, and offer a flag that stops them.

### Coding task: promisify

`util.promisify` turns an error-first callback into a promise. Writing it shows that you know the convention.

```javascript
function promisify(fn) {
  return function (...args) {
    return new Promise((resolve, reject) => {
      fn.call(this, ...args, (error, value) => {
        if (error) reject(error);
        else resolve(value);
      });
    });
  };
}

const divide = (a, b, done) =>
  b === 0 ? done(new Error("division by zero")) : done(null, a / b);
const divideAsync = promisify(divide);
console.log(await divideAsync(6, 3));
await divideAsync(1, 0).catch((error) => console.log(error.message));
```

Output:
```text
2
division by zero
```

A normal `function` keeps `this`, so the result also works as a method. If `fn` throws at once, the promise rejects too, because the error happens inside the function given to `new Promise`.

### Other tasks to practice

You have met all of these in the course. Write each once more without looking: an event emitter with `once`, retry with growing pauses, a rate limiter, a middleware chain, a cache with an age limit, reading a file line by line and counting something, and a server with two routes on plain `node:http`.

### How to behave in the coding round

Repeat the task in your own words, and ask about limits: how large can the input be, what should happen on an error, must the order stay? Write the simple version first and test it aloud with one example. Then name what is missing. Interviewers value a candidate who says "this does not handle a failed job yet" more than one who hopes that nobody notices.

### Exercise

Find the mistake and correct it. The function should return the sizes of all files.

```javascript
async function sizes(paths) {
  const result = [];
  paths.forEach(async (path) => {
    const { size } = await stat(path);
    result.push(size);
  });
  return result;
}
```

### Solution

`forEach` ignores the promises, so the function returns an empty list before any `stat` has finished. A failed `stat` would also be an unhandled rejection. And the order would depend on which file is quicker.

```javascript
import { stat } from "node:fs/promises";

async function sizes(paths) {
  const details = await Promise.all(paths.map((path) => stat(path)));
  return details.map(({ size }) => size);
}
const list = await sizes([import.meta.filename, import.meta.filename]);
console.log(list.length, list[0] === list[1]);
```

Output:
```text
2 true
```

`map` returns the promises, and `Promise.all` waits for all and keeps the order. For thousands of files, use `mapLimit`.

### Key points

- Solve output questions with lists for normal code, nextTick, promises and later phases.
- `try` catches only what is thrown in its block or in promises that are awaited there.
- Practice `mapLimit`, `promisify`, retry, an emitter and a rate limiter until they are easy.
- Name the limits of your solution before the interviewer does.

### Questions

Question: Why does try and catch around setTimeout not catch an error in the callback?
Answer: The try block is finished when the timer fires. The callback runs later from the event loop on its own stack, so the error becomes an uncaught exception. Put the try inside the callback, or use the promise version of the timer and await it.

Question: How do you process 10,000 URLs without starting 10,000 requests at once?
Answer: With a limited number of runners. Each takes the next index from a shared counter, awaits the request and stores the result at that index. Promise.all waits for the runners. A package such as p-limit does the same.

Question: What is wrong with using await inside forEach?
Answer: forEach ignores the returned promises, so the code after it runs before the work is done, and errors are unhandled. Use for...of for one after the other, or Promise.all with map for parallel work.

## Scenario questions with full answers
In the last part of an interview, you get a situation instead of a definition. The interviewer wants to see how you think: do you ask, measure, and weigh alternatives, or do you throw in names of tools? A good answer has a simple order: clarify, find the cause, repair the damage, prevent the next time.

### The API became slow after a release

The question: "Since yesterday's release, all endpoints need two seconds instead of 100 milliseconds. What do you do?"

"All endpoints" is the important word. One slow query would affect one endpoint. Something shared must be the reason: the event loop, the connection pool or the machine. First I limit the damage: if the release is the likely reason, I go back to the previous version. Then I look at the event loop delay and the processor. If both are high, a synchronous piece of code is blocking, and a CPU profile shows it. If the processor is idle, I look at the queue of the connection pool, where a client that is not released, or a long transaction, makes everybody wait. I compare the changes of the release with this. At the end I add an alarm for the number that would have shown it first.

### Design an upload of large videos

The question: "Users upload videos of up to 5 GB, and we create a preview."

The API should not carry the bytes. The client asks for an upload, the API checks the user and the size, stores a row with the status "waiting", and returns a signed address of the object store. The browser sends the file there in parts, so an interruption costs only one part. After the upload, an event puts a job into a queue. A worker in a separate process reads the file as a stream, starts the conversion tool with `spawn` and a time limit, stores the preview, and sets the status to "ready". The job may run twice, so the target name is made from the id and is simply overwritten. The page shows the status by polling or SSE. If files must pass through Node.js, I use `pipeline` from the request to the store, count the bytes, and stop at the limit.

### Choose between a monolith and services

The question: "We are five developers. Should we start with microservices?"

I would start with one application that has clear modules inside, by feature. Several services bring network errors, distributed data, versioned interfaces and much more operation, and five people have no time for that. The usual reasons for a separate service are a different kind of load, such as video work, a different release rhythm, or a separate team. If the modules talk through small interfaces and do not read each other's tables, one of them can be taken out later.

### Users report double payments

The question: "Some customers were charged twice."

First I would find all affected orders and pay the money back, because this harms people now. Then I look for a repeat: the user pressed the button twice, the client or a proxy repeated the request after a time limit, or a job ran twice after a crash. The logs with order id and request id show which. The repair is an idempotency key for the whole way: the client creates it once per purchase, the server stores it with a unique constraint, and passes it to the payment service. Disabling the button helps the user, but it does not solve the problem.

### Compare with other platforms

The question: "Why Node.js and not Java or Go?"

Name facts, not taste. Node.js is strong with many connections that wait, with JSON, with one language for front and back end, and with a very large choice of packages. It is weaker with heavy calculation, because JavaScript runs on one thread per process or worker. Go and Java use all cores within one process more easily. If the team knows one platform well, that often counts more than the rest.

### Short questions that come often

| Question | Short answer |
|---|---|
| Is Node.js single-threaded? | your JavaScript yes, but libuv has a thread pool, and there are worker threads |
| `nextTick` or `setImmediate`? | before the loop goes on, or in the check phase after I/O |
| `spawn` or `exec`? | streams without a shell, or collected output with a shell |
| `dependencies` or `devDependencies`? | needed at runtime, or only while developing |
| what does `npm ci` do? | installs exactly the lock file or fails |
| 401 or 403? | not signed in, or not allowed |
| `pipe` or `pipeline`? | the second handles errors and closes all streams |
| `cluster` or `worker_threads`? | several processes for requests, or threads for calculation |
| what is backpressure? | the slow receiver tells the fast source to wait |

### What you should ask

Good questions show interest: How do you release, and how often? What happens at night when something fails? How are decisions about technology made? What would I work on in the first three months? Prepare also one story of your own about a difficult bug, with what you saw, what you suspected, how you proved it, and what you changed afterwards.

### Exercise

Answer aloud in about two minutes: "Our Node.js service runs in three containers. Every few hours one of them restarts. There is nothing in the log." Then compare.

### Solution

A strong answer goes like this. "Nothing in the log" and a restart suggest that the process was killed from outside. I look at the exit code and the events of the platform. Code 137 together with a memory limit means that the container used too much memory. Then I look at the memory graph: a slow rise until each restart means a leak, and a sudden jump means one large request, for example an export. For a leak, I compare heap snapshots of one container and check what lies outside the heap. For a jump, I look for the request in the access log and change the code to streams. If the liveness check caused the restart instead, I look at the event loop delay, because a blocked process does not answer the check in time. In the meantime I set the V8 limit below the container limit, so that the next failure leaves a message, and I add alarms for memory and restarts.

### Key points

- Clarify the situation first, then find the cause with measurements, repair, and prevent.
- "Everything is slow" points to something shared: event loop, pool, machine.
- Large files go directly to a store, and slow work goes into a queue.
- Idempotency is the answer to every kind of double execution.
- Give reasons with advantages and costs, not only the name of a tool.

### Questions

Question: One endpoint is slow, or all endpoints are slow. How does your search differ?
Answer: One slow endpoint points to its own queries, calls or calculation, so I look at its trace. If all are slow, something shared is the cause, such as a blocked event loop, an empty connection pool, garbage collection or an overloaded machine.

Question: How would you add a nightly report that takes ten minutes to an existing web service?
Answer: Not in the web process. A scheduler puts one job into a queue, a worker process builds the report by streaming the data, and stores the result. The job has a unique key per day, so it does not run twice, and a failure raises an alarm.

Question: When would you split a Node.js monolith into services?
Answer: When a part has clearly different needs, such as heavy calculation, another release rhythm or its own team, and its border is already clear in the code. Before that, the cost of network errors, distributed data and more operation is higher than the benefit.

Question: What would you improve first in a Node.js project that you take over?
Answer: I would make it safe to change: a build with a lock file, tests for the most important ways, structured logs with request ids, error handling in one place and a graceful shutdown. Then I measure and decide what users need most.
