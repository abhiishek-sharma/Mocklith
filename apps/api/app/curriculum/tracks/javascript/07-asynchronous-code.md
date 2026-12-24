---
title: Asynchronous JavaScript
level: intermediate
---

## Callbacks, timers and promises
Some work takes time: a network request, reading a file, waiting for a click. JavaScript runs your code on one thread, so it cannot stand still and wait. While it waited, the page would freeze. Instead you start the work, say what should happen when it is done, and go on. This is **asynchronous** code.

### Timers and callbacks

The oldest form is a callback, a function that is called when the result is ready.

```javascript
const id = setTimeout(() => console.log("never"), 5);
clearTimeout(id);

let ticks = 0;
const timer = setInterval(() => {
  ticks += 1;
  console.log("tick", ticks);
  if (ticks === 2) clearInterval(timer);
}, 5);
console.log("started");
```

Output:
```text
started
tick 1
tick 2
```

`setTimeout` runs a function once after at least the given milliseconds, and `setInterval` runs it again and again. Both return an id with which you can stop them. An interval that nobody stops runs for as long as the page is open.

Callbacks get hard to read when one step depends on another. Each step sits inside the last one, every level needs its own error handling, and you cannot use `return` or `throw` to pass a result outward.

### A promise is a receipt for a result

A **promise** is an object that stands for a result which will come later. It is in one of three states.

- **Pending**: not finished yet.
- **Fulfilled**: finished with a value.
- **Rejected**: failed with an error.

A promise that is fulfilled or rejected is **settled**. It never changes again. You attach functions with `then` for the value, `catch` for the error and `finally` for both.

```javascript
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function loadPrice(item) {
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      if (item === "gold") reject(new Error("price not available"));
      else resolve(20);
    }, 5);
  });
}
loadPrice("tea")
  .then((price) => price * 2)
  .then((total) => console.log("total", total))
  .then(() => loadPrice("gold"))
  .then(() => console.log("skipped"))
  .catch((error) => console.log("failed:", error.message))
  .finally(() => console.log("finished"));
await wait(1);
console.log("this line did not wait for the prices");
```

Output:
```text
this line did not wait for the prices
total 40
failed: price not available
finished
```

`new Promise` takes a function that runs at once. It receives two functions: call `resolve(value)` when the work succeeds and `reject(error)` when it fails. Only the first call counts.

### How chains work

Each `then` returns a **new** promise. What your function returns decides how that new promise settles:

- Return a normal value: the next `then` receives it.
- Return a promise: the chain waits for it and passes on its result.
- Throw an error: the chain is rejected and jumps to the next `catch`.

After a `catch` that returns normally, the chain is healthy again and continues with the next `then`.

The most common mistake is to forget the `return` inside a `then`. The chain then continues at once with `undefined`, and errors from the lost promise are not caught.

```javascript
const save = async () => "saved";
const good = await Promise.resolve().then(() => save());
const bad = await Promise.resolve().then(() => {
  save();
});
console.log(good, bad);
```

Output:
```text
saved undefined
```

### Making promises from other things

`Promise.resolve(value)` gives a fulfilled promise, and `Promise.reject(error)` a rejected one. Wrap an old callback function in `new Promise` once and use the wrapper everywhere. If a function already returns a promise, do not wrap it again: `return fetch(url)` is enough.

> A rejected promise without a `catch` is an **unhandled rejection**. A browser reports it in the console. Node.js ends the program. Every chain needs an end that handles errors, or must be returned to a caller who does.

### Promises start at once

A promise does not start work when you call `then`. The work began when the function was called. `then` only asks for the result. You may call `then` many times on one promise, also after it has settled, and each call gets the same value.

### Exercise

An old function has the form `readOld(name, callback)` and calls `callback(error, text)`. Write `readNew(name)` that returns a promise.

### Solution

```javascript
function readOld(name, callback) {
  setTimeout(() => {
    if (name === "") callback(new Error("no name"));
    else callback(null, `content of ${name}`);
  }, 1);
}
function readNew(name) {
  return new Promise((resolve, reject) => {
    readOld(name, (error, text) => {
      if (error) reject(error);
      else resolve(text);
    });
  });
}
console.log(await readNew("a.txt"));
await readNew("").catch((error) => console.log(error.message));
```

Output:
```text
content of a.txt
no name
```

The error comes first in this old style of callback, which was the custom in Node.js. `util.promisify` does this conversion for you.

### Key points

- Asynchronous code starts work and continues. The result comes later.
- A promise is pending, then fulfilled or rejected, and never changes after that.
- Each `then` returns a new promise that follows what your function returns or throws.
- Forgetting `return` in a `then` breaks the chain and loses errors.
- Always handle rejections or pass the promise on to the caller.

### Questions

Question: What are the states of a promise?
Answer: Pending, fulfilled and rejected. It starts as pending and settles once, either fulfilled with a value or rejected with an error. After that it cannot change, and later calls of resolve or reject are ignored.

Question: What does then return?
Answer: A new promise. If the callback returns a value, the new promise is fulfilled with it. If it returns a promise, the new one waits for it. If it throws, the new one is rejected. This is what makes chains possible.

Question: What problem do promises solve compared with callbacks?
Answer: They give a result object that can be returned, stored and combined. Steps form a flat chain instead of nested functions, and one catch can handle the errors of all steps. A promise also settles only once, while a badly written callback may be called twice.

Question: A then callback calls save() without return, and errors in save are never caught. Why?
Answer: Without return, the chain does not know the promise from save. It continues at once with undefined, and a rejection of save has no handler. Return the promise so that the chain waits for it and catches its errors.

## Writing async and await code
`async` and `await` let you write promise code that reads from top to bottom, like ordinary code. They do not replace promises. They are a clearer way to use them.

```javascript
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function loadUser(id) {
  await wait(2);
  if (id < 0) throw new Error(`bad id ${id}`);
  return { id, name: "Mina" };
}

console.log(loadUser(1) instanceof Promise);
const user = await loadUser(1);
console.log(user.name);
try {
  await loadUser(-1);
} catch (error) {
  console.log("caught", error.message);
}
```

Output:
```text
true
Mina
caught bad id -1
```

Two rules explain everything:

1. An `async` function **always returns a promise**. `return value` fulfills it, and `throw error` rejects it.
2. `await promise` pauses **this function** until the promise settles. It gives the value, or throws the error at that place.

Only the function pauses. The rest of the program goes on, so clicks and other timers still work. `await` is allowed inside `async` functions and at the top level of a module.

### What the order looks like

An `async` function runs normally up to its first `await`. There it gives control back to its caller.

```javascript
async function work() {
  console.log("2 inside, before await");
  await null;
  console.log("4 inside, after await");
}
console.log("1 before the call");
const promise = work();
console.log("3 after the call");
await promise;
console.log("5 finished");
```

Output:
```text
1 before the call
2 inside, before await
3 after the call
4 inside, after await
5 finished
```

Even `await null` lets the caller go on first.

### Missing await

If you forget `await`, you get the promise and not the value. Three signs of this mistake:

- You print the value and see `Promise { <pending> }` or `[object Promise]`.
- A condition such as `if (isAllowed(user))` is always true, because a promise is an object. In a check of rights, this is a security hole.
- A `try` block does not catch the error, because the function call itself did not throw.

```javascript
const isAllowed = async (user) => user === "admin";
if (isAllowed("guest")) console.log("wrong: everybody gets in");
if (await isAllowed("guest")) console.log("not printed");

async function risky() {
  throw new Error("failed later");
}
async function noAwait() {
  try {
    return risky();
  } catch {
    return "handled";
  }
}
async function withAwait() {
  try {
    return await risky();
  } catch {
    return "handled";
  }
}
console.log(await noAwait().catch((error) => error.message));
console.log(await withAwait());
```

Output:
```text
wrong: everybody gets in
failed later
handled
```

Inside a `try`, write `return await`. Without `await` the promise leaves the function before it fails, and the `catch` never sees the error. Outside a `try`, a plain `return` is enough.

### Loops

`for...of` works well with `await`: each turn waits for the last one. `forEach` does not. It calls the function for every item, ignores the promises that come back, and returns at once.

```javascript
const pause = () => new Promise((resolve) => setTimeout(resolve, 2));
const names = ["a", "b"];
names.forEach(async (name) => {
  await pause();
  console.log("forEach", name);
});
console.log("forEach returned");
await pause();
await pause();
for (const name of names) {
  await pause();
  console.log("for of", name);
}
```

Output:
```text
forEach returned
forEach a
forEach b
for of a
for of b
```

`map` with an `async` function gives an array of promises. That is useful together with `Promise.all`, which the next lesson but one covers. `filter` with an `async` function never works: every promise is truthy, so all items stay.

### Handling errors at the right level

You do not need a `try` around every `await`. Let errors travel up, as in normal code, and catch them where you can act: show a message, use a default, or try again.

An event handler or the start of a program has no caller that waits. There you must catch:

```javascript
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    await sendOrder(new FormData(form));
    showMessage("Thank you");
  } catch (error) {
    showMessage("The order was not sent. Please try again.");
    report(error);
  }
});
```

`report` stands for your own logging. Without the `catch`, the user would see nothing at all.

> Never pass an `async` function to `new Promise(async (resolve) => ...)`. Errors inside it do not reject the outer promise. Use the `async` function directly.

### Exercise

`saveAll(items, save)` should save the items one after the other and return the number saved. If one fails, stop and throw an error that says which position failed, with the original error as its cause.

### Solution

```javascript
async function saveAll(items, save) {
  for (const [index, item] of items.entries()) {
    try {
      await save(item);
    } catch (error) {
      throw new Error(`item ${index} was not saved`, { cause: error });
    }
  }
  return items.length;
}
const save = async (item) => {
  if (item === "bad") throw new Error("disk full");
};
console.log(await saveAll(["a", "b"], save));
await saveAll(["a", "bad"], save).catch((error) => {
  console.log(error.message, "-", error.cause.message);
});
```

Output:
```text
2
item 1 was not saved - disk full
```

`await` inside the `try` is what makes the rejection arrive in the `catch`.

### Key points

- An `async` function always returns a promise.
- `await` pauses only the function it is in, and turns a rejection into a thrown error.
- A forgotten `await` makes conditions always true and lets errors escape `try`.
- Use `for...of` for one after the other. `forEach` does not wait.
- Catch errors in event handlers and at the start of the program, because nobody above them will.

### Questions

Question: Why does a try block not catch the error when you call an async function inside it without await?
Answer: The call returns a promise at once and the try block finishes. The error arrives later as a rejection of that promise. With await, the rejection is thrown at that line, so catch receives it.

Question: Does await block the thread?
Answer: No. It pauses only the async function. Control returns to the caller, and other code, events and timers continue. When the promise settles, the rest of the function is queued to run.

Question: Is there a difference between return promise and return await promise?
Answer: Outside try they give the same result to the caller. Inside a try block the await matters: without it the function returns the promise before it fails, and the catch block is skipped.

Question: Why does array.filter(async (x) => await check(x)) keep every item?
Answer: The async callback returns a promise, and a promise is an object, which is truthy. filter does not wait for it. First get all results with Promise.all and map, and then filter by those results.

## The event loop, tasks and microtasks
JavaScript has one main thread that does one thing at a time. Yet a page reacts to clicks, runs timers and loads data, all in what looks like the same moment. The **event loop** makes this possible. Understanding it lets you predict the order of asynchronous code, which is one of the most common interview topics.

### The parts

- The **call stack** holds the functions that are running now. A function is added when it is called and removed when it returns.
- The host (browser or Node.js) does the waiting. It counts timers and handles the network outside your thread.
- The **task queue** holds callbacks that are ready to run: timers, clicks, incoming messages. The specification calls them tasks. Many people say macrotasks.
- The **microtask queue** holds the callbacks of promises (`then`, and the code after an `await`), and functions passed to `queueMicrotask`.

### The rules

1. Take one task and run it until the call stack is empty. Nothing can interrupt it.
2. Then run **all** microtasks, including new ones that are added while this happens.
3. In a browser, draw the screen if it is time to do so.
4. Start again with the next task.

The first run of your script is a task too.

```javascript
console.log("script start");
setTimeout(() => console.log("timer"), 0);
Promise.resolve()
  .then(() => console.log("microtask 1"))
  .then(() => console.log("microtask 3"));
queueMicrotask(() => console.log("microtask 2"));
console.log("script end");
```

Output:
```text
script start
script end
microtask 1
microtask 2
microtask 3
timer
```

Go through it slowly. The script runs to its end first. The timer is ready almost at once, but it is a task, so it must wait. The microtask queue holds "microtask 1" and "microtask 2". When the first one has run, its promise is settled, and only then the second `then` is added to the end of the queue. So "microtask 3" comes after "microtask 2". When the microtasks are done, the timer task runs.

### Where await fits

The code after an `await` is a microtask. The code before it runs at once, as part of the caller.

```javascript
async function load() {
  console.log("A");
  await null;
  console.log("B");
}
setTimeout(() => console.log("timer"), 0);
load().then(() => console.log("C"));
console.log("D");
```

Output:
```text
A
D
B
C
timer
```

`A` belongs to the call. `await` ends the synchronous part, so `D` is next. Then the microtask with `B` runs. When `load` finishes, its promise settles and adds `C`. The timer is last.

### Microtasks run between tasks

Each timer callback is its own task. The microtasks it creates run before the next timer.

```javascript
setTimeout(() => {
  console.log("timer 1");
  Promise.resolve().then(() => console.log("promise in timer 1"));
}, 0);
setTimeout(() => console.log("timer 2"), 0);
```

Output:
```text
timer 1
promise in timer 1
timer 2
```

### Blocking the loop

Because a task cannot be interrupted, long work stops everything else. No click is handled, no timer runs and the screen does not change.

```javascript
const start = performance.now();
setTimeout(() => {
  console.log("waited at least 50 ms:", performance.now() - start >= 50);
}, 0);
while (performance.now() - start < 50) {
  // busy work
}
console.log("busy work done");
```

Output:
```text
busy work done
waited at least 50 ms: true
```

The delay of a timer is a minimum, not an exact time. Browsers also raise very short delays to about 4 milliseconds when timers are nested several levels deep, and slow down timers in tabs that are hidden.

Microtasks can block too. A promise callback that always adds another one keeps the loop in step 2 forever, and no timer or drawing gets a turn.

To keep a page responsive, split long work into pieces and give control back between them, or move it to a worker. The chapter on performance shows both.

### Drawing and animation frames

`requestAnimationFrame(callback)` runs just before the browser draws, usually 60 times per second or more. Use it for changes that move something on the screen. A change that you make and undo within one task is never seen, because the screen is drawn only between tasks.

### Node.js

Node.js has the same two ideas. Its loop goes through phases, such as timers and network events, and it empties the microtask queue after each callback. It also has `setImmediate`, which runs after the current round of network events, and `process.nextTick`, a queue of its own that is emptied before promise callbacks in most situations. In everyday code you need neither.

### Exercise

Write down the order of the output before you look at the solution.

```javascript
console.log(1);
setTimeout(() => console.log(2), 0);
Promise.resolve().then(() => {
  console.log(3);
  setTimeout(() => console.log(4), 0);
});
new Promise((resolve) => {
  console.log(5);
  resolve();
}).then(() => console.log(6));
console.log(7);
```

### Solution

```text
1
5
7
3
6
2
4
```

The function given to `new Promise` runs at once, so 5 is part of the script. Then come the microtasks in order, 3 and 6. The timer that prints 2 was registered first, and the one that prints 4 was only registered during a microtask.

### Key points

- One task runs to its end, then all microtasks run, then the screen may be drawn, then the next task starts.
- Promise callbacks and the code after `await` are microtasks. Timers and events are tasks.
- The function given to `new Promise` and the part of an `async` function before `await` run at once.
- A timer delay is a minimum.
- Long tasks and endless microtasks freeze the page.

### Questions

Question: Why does a promise callback run before a setTimeout callback with a delay of zero?
Answer: Promise callbacks are microtasks, and the microtask queue is emptied as soon as the running code finishes. The timer callback is a separate task, which can start only after that.

Question: JavaScript has one thread. How can it handle many network requests at once?
Answer: The host does the waiting outside the JavaScript thread. When a response arrives, a callback is queued, and the event loop runs it when the stack is empty. Only the handling of results shares the one thread.

Question: What happens if a microtask keeps adding new microtasks?
Answer: The queue never becomes empty, so the loop never reaches the next task or the drawing step. Timers do not fire and the page freezes, just as with an endless loop. Use a timer or another task to give control back.

Question: In which order do the parts of an async function run compared with its caller?
Answer: Everything up to the first await runs immediately, inside the call. Then the caller continues. The rest of the function runs later as a microtask, once the awaited promise has settled and the current code has finished.

## Running async work together
Three requests of one second each take three seconds if you `await` them one after the other. If they do not depend on each other, start them together and they take about one second.

```javascript
const load = async (name, ms) => {
  console.log("start", name);
  await new Promise((resolve) => setTimeout(resolve, ms));
  console.log("end", name);
  return name;
};
await load("a", 20);
await load("b", 5);
console.log("---");
const results = await Promise.all([load("c", 20), load("d", 5)]);
console.log(results);
```

Output:
```text
start a
end a
start b
end b
---
start c
start d
end d
end c
[ 'c', 'd' ]
```

In the first part, `b` starts only when `a` has ended, so the waiting times add up. In the second part, both start at once, and the total time is that of the slower one. The work starts when you call the function, not when you `await` it. `Promise.all` waits for every promise and gives the results in the order you passed them, no matter which one finished first.

> `const a = await load("a"); const b = await load("b");` is one after the other. It is right only when the second call needs the result of the first.

### Four ways to combine

| Function | Fulfilled when | Rejected when |
|---|---|---|
| `Promise.all` | all are fulfilled | the first one is rejected |
| `Promise.allSettled` | all have settled | never |
| `Promise.race` | the first to settle is fulfilled | the first to settle is rejected |
| `Promise.any` | the first one is fulfilled | all are rejected |

```javascript
const ok = (value, ms) => new Promise((done) => setTimeout(done, ms, value));
const fail = (text, ms) =>
  new Promise((_, reject) => setTimeout(() => reject(new Error(text)), ms));

try {
  await Promise.all([ok("a", 5), fail("b failed", 1)]);
} catch (error) {
  console.log("all:", error.message);
}
const settled = await Promise.allSettled([ok("a", 5), fail("b failed", 1)]);
for (const result of settled) {
  console.log(result.status, result.value ?? result.reason.message);
}
console.log("any:", await Promise.any([fail("x", 1), ok("mirror", 5)]));
console.log("race:", await Promise.race([ok("slow", 20), ok("fast", 1)]));
```

Output:
```text
all: b failed
fulfilled a
rejected b failed
any: mirror
race: fast
```

Choose by asking what a failure means. A page that needs all three parts uses `all`. A dashboard with ten independent boxes uses `allSettled`, so that one broken box does not empty the others. Two servers with the same data suit `any`.

### What does not happen

`Promise.all` rejects as soon as one promise fails, but the others **keep running**. A promise is only a result, so it has no way to stop the work behind it. Their results are ignored. To stop work, use an `AbortController`, which the next lesson covers.

With an empty array, `Promise.all([])` is fulfilled at once, while `Promise.race([])` never settles.

### Starting now, waiting later

You can start work early and wait for it when you need it. There is one danger. If the promise is rejected before you `await` it, nobody handles it yet, and Node.js may end the program with an unhandled rejection. Put promises that run at the same time into one `Promise.all`, so that each has a handler from the start.

### Not too many at once

`Promise.all(ids.map(load))` with 5,000 ids starts 5,000 requests. The server may refuse them, and memory use rises. Limit how many run at the same time. The idea: start a few **workers**, and let each take the next item when it has finished one.

```javascript
async function mapLimit(items, limit, work) {
  const results = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const index = next++;
      results[index] = await work(items[index], index);
    }
  }
  const count = Math.min(limit, items.length);
  await Promise.all(Array.from({ length: count }, worker));
  return results;
}
let running = 0;
let most = 0;
const squares = await mapLimit([1, 2, 3, 4, 5], 2, async (n) => {
  running += 1;
  most = Math.max(most, running);
  await new Promise((resolve) => setTimeout(resolve, 2));
  running -= 1;
  return n * n;
});
console.log(squares, "most at once:", most);
```

Output:
```text
[ 1, 4, 9, 16, 25 ] most at once: 2
```

`next++` is safe although two workers use it, because only one piece of JavaScript runs at a time. Nothing can come between reading and raising the number, as there is no `await` in that expression.

### Race conditions still exist

One thread does not mean no races. Between two `await` lines, other code can run and change shared data.

```javascript
let balance = 100;
const pause = () => new Promise((resolve) => setTimeout(resolve, 1));
async function spend(amount) {
  const seen = balance;
  await pause();
  balance = seen - amount;
}
await Promise.all([spend(30), spend(50)]);
console.log(balance);
```

Output:
```text
50
```

Both calls read 100. The later write wins, and the 30 is lost. Do the reading and the writing without an `await` between them, or let the calls run one after the other. In a page, the same thing happens when an old, slow search response arrives after a newer one and replaces it.

### Exercise

`loadProfile(id)` needs a user, and then the orders and the messages of that user, which do not depend on each other. If the messages fail, show an empty list. Write it so that nothing waits without need.

### Solution

```javascript
const getUser = async (id) => ({ id, name: "Mina" });
const getOrders = async (user) => [`order of ${user.name}`];
const getMessages = async () => {
  throw new Error("service down");
};
async function loadProfile(id) {
  const user = await getUser(id);
  const [orders, messages] = await Promise.all([
    getOrders(user),
    getMessages(user).catch(() => []),
  ]);
  return { name: user.name, orders, messages };
}
console.log(await loadProfile(1));
```

Output:
```text
{ name: 'Mina', orders: [ 'order of Mina' ], messages: [] }
```

The user comes first, because the others need it. The `catch` on the single promise gives a default for the part that may fail, and a failure of the orders still rejects the whole call.

### Key points

- Start independent work together with `Promise.all`. It keeps the order of the input.
- `allSettled` never rejects, `any` wants the first success, and `race` takes the first to settle.
- A rejected `Promise.all` does not stop the other work.
- Limit how many operations run at once.
- Shared data can change at every `await`, so races are possible on one thread.

### Questions

Question: One of five requests in Promise.all fails. What do you receive, and what happens to the other four?
Answer: You receive a rejection with that error straight away. The other requests are not cancelled and run to the end, but their results are ignored. Use allSettled to keep every result, or an AbortSignal to stop the rest.

Question: What is the difference between Promise.race and Promise.any?
Answer: race settles with the first promise that settles, whether it succeeds or fails. any waits for the first success and ignores failures. It rejects with an AggregateError only when all of them fail.

Question: Two await lines in a row make a page slow. How do you find out whether you can speed it up?
Answer: Check whether the second call uses the result of the first. If not, start both and wait with Promise.all, so the total time is that of the slowest one and not the sum. If it does, the order is needed.

Question: How can a race condition happen when JavaScript has one thread?
Answer: At every await other code may run. If a function reads a shared value, waits, and then writes a result based on the old value, a second call in between loses its change. Keep read and write together, or run the operations one at a time.

## Cancelling, timeouts and async iteration
A promise cannot be stopped from outside. But users leave pages, type new search words and lose patience. You need a way to say "I no longer want this". The standard way is an **AbortController**.

### The controller and its signal

The controller has two parts. You keep the controller and call `abort()` when you want to stop. You pass its `signal` to the function that does the work.

```javascript
function wait(ms, signal) {
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted();
    const id = setTimeout(() => {
      signal?.removeEventListener("abort", stop);
      resolve("finished");
    }, ms);
    function stop() {
      clearTimeout(id);
      reject(signal.reason);
    }
    signal?.addEventListener("abort", stop, { once: true });
  });
}
const controller = new AbortController();
const work = wait(1000, controller.signal);
controller.abort();
try {
  await work;
} catch (error) {
  console.log(error.name, controller.signal.aborted);
}
console.log(await wait(1));
```

Output:
```text
AbortError true
finished
```

The function has to cooperate. It checks the signal at the start, listens for the `abort` event, cleans up and rejects. `signal.reason` is an error with the name `AbortError`, unless you passed your own reason to `abort`. `fetch` and many other functions accept a signal already: `fetch(url, { signal })`.

An aborted request is not a failure that the user must hear about. So check for it:

```javascript
let current;
async function search(text) {
  current?.abort();
  current = new AbortController();
  try {
    const url = `/search?q=${encodeURIComponent(text)}`;
    const response = await fetch(url, { signal: current.signal });
    showResults(await response.json());
  } catch (error) {
    if (error.name !== "AbortError") showMessage("The search failed");
  }
}
```

Each new search stops the one before. An old answer can never replace a newer one, and the network has less to do.

One signal can stop many things. `addEventListener` takes a signal too, so one `abort()` can remove all listeners of a closed window.

### Timeouts

A request without a time limit may hang for minutes. `AbortSignal.timeout(ms)` gives a signal that aborts by itself, with an error named `TimeoutError`. `AbortSignal.any([a, b])` joins several signals.

```javascript
const response = await fetch("/report", {
  signal: AbortSignal.any([controller.signal, AbortSignal.timeout(5000)]),
});
```

For work that takes no signal, you can race it against a timer. The caller stops waiting, but the work itself goes on.

```javascript
function withTimeout(promise, ms) {
  let id;
  const timer = new Promise((_, reject) => {
    id = setTimeout(() => reject(new Error(`no answer in ${ms} ms`)), ms);
  });
  return Promise.race([promise, timer]).finally(() => clearTimeout(id));
}
const slow = new Promise((resolve) => setTimeout(resolve, 30, "late"));
await withTimeout(slow, 5).catch((error) => console.log(error.message));
console.log(await withTimeout(Promise.resolve("quick"), 5));
```

Output:
```text
no answer in 5 ms
quick
```

Clearing the timer matters. Without it, a waiting timer would keep a Node.js program alive after the work is done.

### Trying again

Some failures pass quickly: a lost connection, or a server that is busy (status 429 or 503). Trying again helps, if you follow a few rules.

- Wait longer after each failure, for example 100, 200 and 400 milliseconds. This is **exponential backoff**. Add a small random part, so that many clients do not return in the same moment.
- Stop after a few attempts.
- Repeat only operations that are safe to repeat. Reading is safe. Sending a payment twice is not, unless the server can recognize the repeat.
- Do not repeat an error that will not change, such as 404 or a failed check of the input.

The chapter on writing helpers builds a full `retry` function.

### Async iteration

Sometimes results arrive one after another: pages of a list, lines of a file, pieces of a response. An **async iterable** has a method `Symbol.asyncIterator`, and its `next` returns a promise. `for await...of` loops over it. The easy way to make one is an async generator.

```javascript
const pages = {
  1: { items: ["a", "b"], next: 2 },
  2: { items: ["c"], next: null },
};
const getPage = async (number) => pages[number];

async function* allItems() {
  let page = 1;
  while (page) {
    const { items, next } = await getPage(page);
    yield* items;
    page = next;
  }
}
for await (const item of allItems()) {
  console.log(item);
}
```

Output:
```text
a
b
c
```

The caller sees one simple stream of items and does not know about pages. A new page is loaded only when the loop needs it, and `break` stops the loading.

In current Node.js you can read a large response or file in the same way, piece by piece, without holding all of it in memory.

### Exercise

Write `poll(check, delay, signal)`. It calls the async function `check` until it returns a truthy value, waits `delay` milliseconds between the calls, and stops when the signal aborts.

### Solution

```javascript
async function poll(check, delay, signal) {
  while (true) {
    signal?.throwIfAborted();
    const result = await check();
    if (result) return result;
    await new Promise((resolve) => setTimeout(resolve, delay));
  }
}
let calls = 0;
const ready = async () => (++calls === 3 ? "ready" : null);
console.log(await poll(ready, 1), calls);

const stop = AbortSignal.timeout(10);
const result = poll(async () => null, 1, stop);
console.log(await result.catch((error) => error.name));
```

Output:
```text
ready 3
TimeoutError
```

The check happens at the start of every turn, so the loop ends soon after the signal aborts. A plain `setInterval` would be worse, because it can start a new call before the last one has answered.

### Key points

- `controller.abort()` tells everyone who holds the `signal`, and the working function must react to it.
- Treat an `AbortError` as normal and do not show it as a failure.
- `AbortSignal.timeout(ms)` adds a time limit to `fetch`.
- `Promise.race` with a timer stops the waiting but not the work.
- `for await...of` reads values that arrive over time, and an async generator produces them.

### Questions

Question: How do you cancel a fetch request?
Answer: Create an AbortController, pass its signal in the options of fetch, and call controller.abort(). The promise is rejected with an AbortError, which the code should treat as expected and not as a failure.

Question: A search box shows results for an older word. What happened and how do you fix it?
Answer: The answer to an earlier request arrived after the answer to a later one. Abort the previous request before each new one, or remember the number of the latest request and ignore answers that belong to an older number.

Question: What is exponential backoff and why add randomness?
Answer: The waiting time grows after each failure, so a struggling server gets room to recover. A random part spreads the clients over time. Otherwise all clients that failed together would return together and cause the next failure.

Question: Which requests may be retried without extra care?
Answer: Those that have the same effect when repeated, such as reading data or setting a value to a fixed state. A request that creates an order or a payment can run twice if only the answer was lost. It needs a unique key that lets the server recognize the repeat.
