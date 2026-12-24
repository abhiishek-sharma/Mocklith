---
title: Functional patterns and helpers from scratch
level: advanced
---

## Functional patterns: pure functions, currying and memoize
**Functional programming** is a style in which you build a program from small functions that take values and return new values. JavaScript does not force it on you, but many of its ideas make everyday code easier to test and to change.

### A pure center

A **pure function** gives the same result for the same arguments and changes nothing outside itself. Real programs must also read the clock, save data and draw. The trick is to keep these effects at the edge, and to put the decisions in pure functions in the middle.

```javascript
// Mixed: hard to test, because it reads the clock and prints.
function greetNow(name) {
  const hour = new Date().getHours();
  console.log(hour < 12 ? `Good morning, ${name}` : `Hello, ${name}`);
}

// Split: the decision is pure, the edge is one line.
const greeting = (name, hour) =>
  hour < 12 ? `Good morning, ${name}` : `Hello, ${name}`;
console.log(greeting("Mina", 9));
console.log(greeting("Mina", 12));
```

Output:
```text
Good morning, Mina
Hello, Mina
```

The second form can be tested with any hour. The program calls `greeting(name, new Date().getHours())` in one place.

### Composition

**Composition** means passing the result of one function to the next. A small helper, usually called `pipe`, does it for any number of functions, from left to right.

```javascript
const pipe =
  (...steps) =>
  (input) =>
    steps.reduce((value, step) => step(value), input);

const trim = (text) => text.trim();
const words = (text) => text.split(/\s+/);
const capitalize = (list) => list.map((w) => w[0].toUpperCase() + w.slice(1));
const join = (list) => list.join(" ");

const toTitle = pipe(trim, words, capitalize, join);
console.log(toTitle("  the green   tea "));
```

Output:
```text
The Green Tea
```

`reduce` starts with the input and hands the value from step to step. Each step does one thing and can be tested alone. When a chain has only two steps, `join(words(text))` is just as clear, so do not use a helper for its own sake. For asynchronous steps, use `await` lines.

### Currying and partial application

**Partial application** fixes some arguments of a function now and leaves the rest for later. You have seen `bind` do this. **Currying** changes a function with several parameters into a chain of functions that take them bit by bit.

```javascript
function curry(fn) {
  return function curried(...args) {
    if (args.length >= fn.length) return fn(...args);
    return (...more) => curried(...args, ...more);
  };
}
const between = curry((low, high, value) => value >= low && value <= high);
const isAdultAge = between(18)(120);
console.log([5, 18, 40, 200].filter(isAdultAge));
console.log(between(1, 10, 5), between(1)(10, 50));
```

Output:
```text
[ 18, 40 ]
true false
```

`fn.length` is the number of parameters without a default and before any rest parameter. While there are too few arguments, `curried` returns a function that remembers what it has. Interviewers like this function because it needs closures, rest, spread and recursion. In daily work, an arrow function such as `(age) => between(18, 120, age)` is usually clearer.

### Memoize

If a pure function is slow and is called again with the same arguments, store its results. This is called **memoization**.

```javascript
function memoize(fn, keyOf = (first) => first) {
  const cache = new Map();
  return (...args) => {
    const key = keyOf(...args);
    if (cache.has(key)) return cache.get(key);
    const result = fn(...args);
    cache.set(key, result);
    return result;
  };
}
let calls = 0;
const slowSquare = (n) => {
  calls += 1;
  return n * n;
};
const square = memoize(slowSquare);
console.log(square(9), square(9), square(3), "calls:", calls);

const area = memoize((w, h) => w * h, (w, h) => `${w}x${h}`);
console.log(area(2, 3), area(2, 4));
```

Output:
```text
81 81 9 calls: 2
6 8
```

Three questions decide whether it is right:

- **Is the function pure?** If the result depends on the time or on outside data, the cache gives old answers.
- **What is the key?** With several arguments, a key made from only the first one gives wrong results, so you pass `keyOf`. For objects, the reference is the key, unless you build a text from the content.
- **How large can the cache become?** Add a limit, as in the LRU cache of the last chapter but one.

For asynchronous functions, store the **promise**. Then two calls at the same time share one request. Remove it from the cache when it is rejected, or the failure is remembered forever.

### Data that never changes in place

The lesson on copies showed immutable updates. In this style they are the rule: a function returns new data and leaves the old alone. You can compare versions by reference, keep old states for an undo button, and trust that no function changes your data behind your back. The cost is more copying, so inside one function a local array with `push` is fine. Nobody outside sees it.

### Do not overdo it

A chain of eight clever functions can be harder to read than a loop of six lines. Use names that say what a step means. Prefer the version that a new colleague understands on the first reading.

### Exercise

Write `memoizeAsync(load)` for a function with one argument. Calls with the same argument share one promise. A failed load is forgotten.

### Solution

```javascript
function memoizeAsync(load) {
  const cache = new Map();
  return (key) => {
    if (!cache.has(key)) {
      const promise = load(key).catch((error) => {
        cache.delete(key);
        throw error;
      });
      cache.set(key, promise);
    }
    return cache.get(key);
  };
}
let requests = 0;
const load = memoizeAsync(async (id) => {
  requests += 1;
  if (requests === 1) throw new Error("offline");
  return `user ${id}`;
});
await load(1).catch((error) => console.log(error.message));
console.log(await Promise.all([load(1), load(1)]), requests);
```

Output:
```text
offline
[ 'user 1', 'user 1' ] 2
```

The first failure was removed, so the next call tried again. The two calls at the same time made one request.

### Key points

- Keep decisions in pure functions and effects at the edge.
- `pipe` passes a value through functions from left to right.
- Currying lets a function take its arguments in parts. `fn.length` tells how many it needs.
- Memoize only pure functions, choose the key with care, and limit the size.
- For async functions, cache the promise and drop it on failure.

### Questions

Question: What is a pure function and why does it matter?
Answer: Its result depends only on its arguments, and it changes nothing outside. It is easy to test, safe to call again, and its results can be cached. Effects such as saving or drawing are kept in a small outer layer.

Question: What is the difference between currying and partial application?
Answer: Partial application fixes some arguments of a function and returns a function for the rest, as bind does. Currying turns a function into one that can take its arguments in several calls. A curried function makes partial application easy.

Question: What can go wrong with memoization?
Answer: The function may not be pure, so the cache returns old results. The key may ignore some arguments. The cache may grow without a limit. With async functions, a stored rejection would repeat the failure for every later call.

Question: How would you write pipe?
Answer: Return a function that takes the input and runs reduce over the list of functions, starting with the input and calling each function with the value so far. With an empty list it returns the input unchanged.

## Writing debounce and throttle
Some events fire far more often than you can use them. A user types ten letters, and you do not want ten searches. A page scrolls, and you do not want to save the position a hundred times per second. Two small helpers solve this, and almost every interview loop for front end jobs asks for one of them.

- **Debounce** waits until the calls stop. It runs once, after a pause of a given length. Use it for search while typing, automatic saving, and checks of a field.
- **Throttle** runs at most once per period while the calls go on. Use it for scrolling, dragging and progress reports.

```text
calls      x x x x x . . . . . x x
debounce   . . . . . . . x . . . . . x
throttle   x . . x . . x . . . x . . x
```

### Debounce, step by step

Keep the id of a timer in a closure. Every call cancels the last timer and starts a new one. Only a timer that is not cancelled gets to run.

```javascript
function debounce(fn, delay) {
  let timer;
  function debounced(...args) {
    clearTimeout(timer);
    timer = setTimeout(() => {
      fn.apply(this, args);
    }, delay);
  }
  debounced.cancel = () => clearTimeout(timer);
  return debounced;
}

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const search = debounce((text) => console.log("search", text), 20);
search("t");
search("te");
search("tea");
await pause(60);
search("teapot");
search.cancel();
await pause(60);
console.log("end");
```

Output:
```text
search tea
end
```

Look at the details an interviewer checks:

- `...args` is taken from the latest call, so the search uses `"tea"`.
- `debounced` is a normal function, so it receives `this` from its caller. The arrow function in the timer keeps that `this`, and `apply` passes it on. The helper then also works as a method.
- `cancel` is needed when the view closes. Otherwise the timer runs after the page has moved on.

One mistake is very common. The helper must be created **once**. If you write `onInput = () => debounce(search, 300)()`, or create it anew each time a component draws, each call has its own timer, and nothing is delayed together.

### Running at the start

Sometimes the first call should run at once, and the following ones should be ignored until there is a pause. This is the **leading edge**, and it prevents double clicks on a button.

```javascript
function debounceLeading(fn, delay) {
  let timer;
  return function (...args) {
    const isFirst = timer === undefined;
    clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
    }, delay);
    if (isFirst) fn.apply(this, args);
  };
}
const pay = debounceLeading((id) => console.log("pay", id), 20);
pay(1);
pay(2);
await new Promise((resolve) => setTimeout(resolve, 60));
pay(3);
```

Output:
```text
pay 1
pay 3
```

### Throttle

The simplest version remembers the time of the last run and ignores calls that come too early. It has a weakness: the last call may be ignored, so after scrolling stops, the saved position is a little wrong. A better version runs at the start and also once at the end, with the newest arguments.

```javascript
function throttle(fn, period, now = () => performance.now()) {
  let last = -Infinity;
  let timer;
  let lastArgs;
  return function (...args) {
    const waited = now() - last;
    lastArgs = args;
    if (waited >= period) {
      last = now();
      fn.apply(this, args);
    } else if (timer === undefined) {
      timer = setTimeout(() => {
        timer = undefined;
        last = now();
        fn.apply(this, lastArgs);
      }, period - waited);
    }
  };
}
const save = throttle((y) => console.log("save", y), 30);
save(1);
save(2);
save(3);
await new Promise((resolve) => setTimeout(resolve, 80));
save(4);
```

Output:
```text
save 1
save 3
save 4
```

The first call runs at once. The second starts a timer for the rest of the period. The third only replaces the stored arguments. When the timer fires, it uses the newest ones. After a long pause, call 4 runs at once again.

A small gap remains. If the timer is late and a new call arrives after the period has passed, both the call and the timer run. To close it, clear the timer in the first branch. Say this aloud in an interview, even if you do not write it.

### Which one, and when neither

| Situation | Helper |
|---|---|
| search while typing | debounce, 200 to 400 ms |
| save a draft | debounce, with a longest waiting time |
| scroll or drag position | throttle, or `requestAnimationFrame` for drawing |
| button that starts a payment | disable the button and check on the server |
| late loading of images | `IntersectionObserver` |

Debounce has a danger for saving: if the user never pauses, it never runs. Libraries offer a `maxWait` option, which forces a run after a given time.

> Neither helper protects against old answers. A debounced search can still have two requests on the way. Combine it with an `AbortController`.

### Exercise

Add `flush()` to `debounce`: it runs a waiting call at once and does nothing if none is waiting. It is useful before a page closes.

### Solution

```javascript
function debounce(fn, delay) {
  let timer;
  let waiting = null;
  const run = () => {
    clearTimeout(timer);
    if (!waiting) return;
    const { self, args } = waiting;
    waiting = null;
    fn.apply(self, args);
  };
  function debounced(...args) {
    clearTimeout(timer);
    waiting = { self: this, args };
    timer = setTimeout(run, delay);
  }
  debounced.flush = run;
  return debounced;
}
const save = debounce((text) => console.log("saved", text), 1000);
save("draft 1");
save("draft 2");
save.flush();
save.flush();
```

Output:
```text
saved draft 2
```

`waiting` holds the newest call. It is set to `null` before the function runs, so a second `flush` finds nothing to do, and the timer cannot run it again.

### Key points

- Debounce runs once after the calls stop. Throttle runs at most once per period.
- Both keep a timer in a closure, so create the helper once and reuse it.
- Pass on the newest arguments and `this`.
- Offer `cancel`, and use it when the view closes.
- A throttle should also run at the end, so that the last value is not lost.

### Questions

Question: What is the difference between debounce and throttle?
Answer: Debounce waits for a pause and then runs once, so during constant calls it does not run at all. Throttle runs regularly, at most once per period, while the calls continue. Typing in a search box suits the first, and scrolling suits the second.

Question: Why does a debounced handler not work when it is created inside a component on each render?
Answer: Each render makes a new helper with its own timer. The earlier timers are not cancelled, because the new helper does not know them, so every call runs after its delay. Create it once and keep it between renders.

Question: Why use fn.apply(this, args) inside the timer instead of fn()?
Answer: The original function may need its arguments and its this. The outer normal function receives both, the arrow function in the timer keeps this, and apply passes them on. A plain fn() would lose them.

Question: Your autosave uses debounce with one second, and a user who types without stopping loses ten minutes of text in a crash. What do you change?
Answer: The debounce never ran because there was no pause. Add a longest waiting time, for example ten seconds, after which it runs even during typing, and run a waiting save when the page is hidden.

## Writing deep clone and deep equal
You know that `structuredClone` copies nested data, and that `===` compares only references. Writing both helpers yourself is a frequent interview task. It shows whether you know the types of the language, recursion, and the edge cases.

### A first deep clone

Start with the smallest version that is right for plain data. Primitives are returned as they are. Arrays and objects are built new, and each value inside is cloned in the same way.

```javascript
function clonePlain(value) {
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map(clonePlain);
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, clonePlain(item)]),
  );
}
const source = { id: 1, tags: ["a", { deep: true }], none: null };
const copy = clonePlain(source);
copy.tags[1].deep = false;
console.log(source.tags[1].deep, copy.tags[1].deep, copy.none);
```

Output:
```text
true false null
```

`value.map(clonePlain)` passes three arguments, but `clonePlain` uses only the first, so it is safe here.

### What is still missing

- An object that refers to itself makes the function call itself forever, until the call stack is full.
- A `Date`, a `Map` or a `Set` becomes `{}`.
- Two properties that share one inner object get two separate copies.
- The class of an object is lost.

One idea solves the first and the third. Keep a `Map` from each original to its copy. Before you copy an object, look whether you did so already. Register the copy **before** you copy what is inside, so that a circle finds it.

```javascript
function deepClone(value, seen = new Map()) {
  if (value === null || typeof value !== "object") return value;
  if (seen.has(value)) return seen.get(value);
  if (value instanceof Date) return new Date(value);
  if (value instanceof RegExp) return new RegExp(value.source, value.flags);

  if (value instanceof Map) {
    const copy = new Map();
    seen.set(value, copy);
    for (const [key, item] of value) {
      copy.set(deepClone(key, seen), deepClone(item, seen));
    }
    return copy;
  }
  if (value instanceof Set) {
    const copy = new Set();
    seen.set(value, copy);
    for (const item of value) copy.add(deepClone(item, seen));
    return copy;
  }
  const copy = Array.isArray(value)
    ? []
    : Object.create(Object.getPrototypeOf(value));
  seen.set(value, copy);
  for (const key of Reflect.ownKeys(value)) {
    if (Array.isArray(value) && key === "length") continue;
    copy[key] = deepClone(value[key], seen);
  }
  return copy;
}

const shared = { n: 1 };
const data = { when: new Date(0), sizes: new Map([["s", shared]]), shared };
data.self = data;
const result = deepClone(data);
console.log(result !== data, result.self === result);
console.log(result.when.getTime(), result.sizes.get("s") === result.shared);
console.log(result.shared === shared);
```

Output:
```text
true true
0 true
false
```

`Reflect.ownKeys` gives all own keys, with symbols and keys that loops skip. `Object.create(Object.getPrototypeOf(value))` keeps the class. Functions are returned as they are, because sharing them is harmless in most cases. Private `#fields` cannot be copied from outside, so for real classes a `clone()` method in the class is better.

In a project, use `structuredClone`. In an interview, say that first, and then write your own version, starting with the plain one and adding cases while you talk.

### Deep equal

Two values are deeply equal if they are the same primitive, or if they have the same shape and all parts are equal.

```javascript
function deepEqual(a, b) {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object") return false;
  if (a === null || b === null) return false;
  if (Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) return false;
  if (a instanceof Date) return a.getTime() === b.getTime();
  if (a instanceof Map) {
    if (a.size !== b.size) return false;
    return [...a].every(([key, v]) => b.has(key) && deepEqual(v, b.get(key)));
  }
  if (a instanceof Set) {
    return a.size === b.size && [...a].every((item) => b.has(item));
  }
  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length) return false;
  return keys.every((key) => Object.hasOwn(b, key) && deepEqual(a[key], b[key]));
}
console.log(deepEqual({ a: [1, { b: 2 }] }, { a: [1, { b: 2 }] }));
console.log(deepEqual({ a: undefined }, { b: undefined }));
console.log(deepEqual([1, 2], [1, 2, 3]), deepEqual([], {}));
console.log(deepEqual(new Date(5), new Date(5)), deepEqual(NaN, NaN));
```

Output:
```text
true
false
false false
true true
```

Check the reasons for the lines that people forget:

- `Object.is` makes `NaN` equal to itself. It also says that 0 and -0 differ. If you do not want that, add `a === b ||`.
- The number of keys is compared first. Without it, `{ a: 1 }` would equal `{ a: 1, b: 2 }`.
- `Object.hasOwn` is needed for the second test. Both `a` and `b` have one key, and reading a missing key also gives `undefined`.
- Comparing the prototypes keeps an array from being equal to an object.

This version compares the items of a `Set` and the keys of a `Map` by reference only, and it does not handle circles. Say such limits aloud. Knowing them counts for more than another twenty lines.

### Cost

Both functions visit every value once, so the time grows with the size of the data. Very deep nesting can fill the call stack. If a program compares or clones large data in every frame, the better answer is immutable updates, where a comparison of two references is enough.

### Exercise

Write `flattenKeys(object)` that turns nested objects into one level with keys joined by dots. `{ a: { b: 1, c: { d: 2 } }, e: [3] }` becomes `{ "a.b": 1, "a.c.d": 2, e: [3] }`. Arrays stay as they are.

### Solution

```javascript
function flattenKeys(object, prefix = "", result = {}) {
  for (const [key, value] of Object.entries(object)) {
    const path = prefix ? `${prefix}.${key}` : key;
    const isPlain =
      value !== null && typeof value === "object" && !Array.isArray(value);
    if (isPlain) flattenKeys(value, path, result);
    else result[path] = value;
  }
  return result;
}
console.log(flattenKeys({ a: { b: 1, c: { d: 2 } }, e: [3], f: null }));
```

Output:
```text
{ 'a.b': 1, 'a.c.d': 2, e: [ 3 ], f: null }
```

The same recursion walks the tree, and the path grows on the way down. The check for `null` comes first, because `typeof null` is `"object"`.

### Key points

- In a recursive clone, handle primitives and `null` first, then arrays, then objects.
- A `Map` from originals to copies solves circles and shared parts. Fill it before going deeper.
- `Date`, `Map`, `Set` and `RegExp` need their own cases.
- In deep equal, compare the number of keys and use `Object.hasOwn`.
- In real projects use `structuredClone` and the comparison of your test tool.

### Questions

Question: How do you handle circular references in a deep clone?
Answer: Keep a Map or WeakMap from each original object to its copy. Before cloning an object, return the stored copy if there is one. Store the copy before cloning the properties, so that a reference back to the object finds it.

Question: Why is typeof value === "object" not enough at the start of a clone function?
Answer: It is also true for null, and reading the entries of null throws. It is also true for arrays, dates, maps and sets, which each need their own treatment.

Question: Why does a deep equal function need Object.hasOwn and a comparison of the key counts?
Answer: Without the count, an object with additional keys would look equal. Without hasOwn, a key that is missing and a key whose value is undefined would look the same. Together they make sure that both objects have exactly the same keys.

Question: Would you use your own deepClone in production?
Answer: Normally no. structuredClone is built in, handles circles and most data types, and is tested. I would write my own only for a need that it does not cover, such as keeping classes, and even then a clone method in the class is often better.

## Writing promise helpers
Promises have a small interface, so it is a good exercise to build the well known helpers yourself. You will use `retry` in real projects, and `promiseAll` is one of the most asked coding tasks.

### Promise.all from scratch

Think about what the real one promises:

- It accepts any iterable, and items that are not promises too.
- The results are in the order of the input.
- The first rejection rejects the whole.
- An empty input gives an empty array at once.

```javascript
function promiseAll(iterable) {
  return new Promise((resolve, reject) => {
    const items = [...iterable];
    const results = new Array(items.length);
    let left = items.length;
    if (left === 0) resolve(results);
    items.forEach((item, index) => {
      Promise.resolve(item).then((value) => {
        results[index] = value;
        left -= 1;
        if (left === 0) resolve(results);
      }, reject);
    });
  });
}
const after = (ms, value) =>
  new Promise((resolve) => setTimeout(resolve, ms, value));
console.log(await promiseAll([after(10, "slow"), "plain", after(1, "fast")]));
console.log(await promiseAll([]));
await promiseAll([after(5, 1), Promise.reject(new Error("no"))]).catch((e) => {
  console.log(e.message);
});
```

Output:
```text
[ 'slow', 'plain', 'fast' ]
[]
no
```

The two usual mistakes are both about order. If you write `results.push(value)`, the results come in the order of finishing. If you test `results.length === items.length`, it can be true too early, because `results[2] = x` sets the length to 3 at once. Count the ones that are left.

`Promise.resolve(item)` turns a plain value into a promise and leaves a promise as it is. `reject` may be called several times. Only the first call counts.

### allSettled, race and any

With one more idea, each is only a few lines:

```javascript
const allSettled = (items) =>
  Promise.all(
    [...items].map((item) =>
      Promise.resolve(item).then(
        (value) => ({ status: "fulfilled", value }),
        (reason) => ({ status: "rejected", reason }),
      ),
    ),
  );
const race = (items) =>
  new Promise((resolve, reject) => {
    for (const item of items) Promise.resolve(item).then(resolve, reject);
  });
const outcome = await allSettled([1, Promise.reject("broken")]);
console.log(outcome);
console.log(await race([new Promise(() => {}), Promise.resolve("first")]));
```

Output:
```text
[
  { status: 'fulfilled', value: 1 },
  { status: 'rejected', reason: 'broken' }
]
first
```

In `allSettled`, every promise is changed into one that cannot fail, and then `Promise.all` does the rest. `race` lets everybody call the same `resolve` and `reject`, and the first one wins.

### Retry with growing pauses

```javascript
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function retry(work, options = {}) {
  const {
    attempts = 4,
    base = 100,
    shouldRetry = () => true,
    random = Math.random,
    wait = sleep,
  } = options;
  for (let attempt = 1; ; attempt++) {
    try {
      return await work(attempt);
    } catch (error) {
      if (attempt >= attempts || !shouldRetry(error)) throw error;
      const longest = base * 2 ** (attempt - 1);
      await wait(longest / 2 + (random() * longest) / 2);
    }
  }
}

const pauses = [];
const test = { random: () => 1, wait: async (ms) => pauses.push(ms) };
const result = await retry(async (attempt) => {
  if (attempt < 4) throw new Error("busy");
  return `worked on attempt ${attempt}`;
}, test);
console.log(result, pauses);

const notFound = Object.assign(new Error("missing"), { status: 404 });
await retry(() => Promise.reject(notFound), {
  ...test,
  shouldRetry: (error) => error.status >= 500,
}).catch((error) => console.log(error.message, pauses.length));
```

Output:
```text
worked on attempt 4 [ 100, 200, 400 ]
missing 3
```

Read it part by part. `return await` keeps the error inside the `try`. After the last attempt the original error goes to the caller, so nothing is hidden. The pause doubles each time, and half of it is random, so that many clients spread out. `shouldRetry` stops at once for an error that will not change. `random` and `wait` are parameters so that a test needs no real time.

### Promisify

This helper changes an old function, whose last argument is a callback of the form `(error, result)`, into one that returns a promise.

```javascript
const promisify =
  (fn) =>
  (...args) =>
    new Promise((resolve, reject) => {
      fn(...args, (error, result) => (error ? reject(error) : resolve(result)));
    });

const divide = (a, b, callback) =>
  b === 0 ? callback(new Error("division by zero")) : callback(null, a / b);
const divideAsync = promisify(divide);
console.log(await divideAsync(9, 3));
await divideAsync(1, 0).catch((error) => console.log(error.message));
```

Output:
```text
3
division by zero
```

It loses `this`. If the old function is a method, pass a bound version of it.

### One after the other

Sometimes jobs must not overlap, for example saves to one file. A queue can be a single promise that every new job is attached to.

```javascript
function createQueue() {
  let last = Promise.resolve();
  return (job) => {
    const result = last.then(job);
    last = result.catch(() => {});
    return result;
  };
}
const add = createQueue();
const job = (name, ms) => async () => {
  await new Promise((resolve) => setTimeout(resolve, ms));
  console.log("done", name);
};
await Promise.all([add(job("first", 10)), add(job("second", 1))]);
```

Output:
```text
done first
done second
```

The second job is shorter but waits for its turn. `last` swallows the error so that one failed job does not stop the queue, while the caller still receives the rejection through `result`.

### Exercise

Write `promiseAny(items)`: the first success wins, and if all fail, it rejects with an `AggregateError` that holds the errors in the order of the input.

### Solution

```javascript
function promiseAny(items) {
  return new Promise((resolve, reject) => {
    const list = [...items];
    const errors = new Array(list.length);
    let left = list.length;
    const fail = () => reject(new AggregateError(errors, "all failed"));
    if (left === 0) fail();
    list.forEach((item, index) => {
      Promise.resolve(item).then(resolve, (error) => {
        errors[index] = error;
        left -= 1;
        if (left === 0) fail();
      });
    });
  });
}
const no = (text) => Promise.reject(new Error(text));
console.log(await promiseAny([no("a"), Promise.resolve("b")]));
await promiseAny([no("a"), no("c")]).catch((error) => {
  console.log(error.name, error.errors.map((e) => e.message));
});
```

Output:
```text
b
AggregateError [ 'a', 'c' ]
```

It is `promiseAll` turned around: one success ends it, and the failures are counted.

### Key points

- In `promiseAll`, store results by index and count the open ones.
- Wrap each item in `Promise.resolve`, and treat the empty input separately.
- A retry needs a limit, growing pauses with a random part, and a test for errors that should not be repeated.
- Pass in the clock and the random source, so that tests are fast and exact.

### Questions

Question: What are the common mistakes in a hand-written Promise.all?
Answer: Pushing results in the order of finishing instead of storing them by index, checking the length of the result array instead of counting open promises, forgetting plain values that are not promises, and never resolving for an empty input.

Question: Why does the retry function use return await work() and not return work()?
Answer: Without await, the promise leaves the try block before it is rejected, so the catch never runs and there is no second attempt. With await, the rejection is thrown inside the try.

Question: Which errors should a retry not repeat?
Answer: Errors that will be the same next time, such as wrong input (400), missing rights (403) or not found (404), and an abort by the user. Repeat timeouts, lost connections, 429 and 503, and only for operations that are safe to run twice.

Question: How do you make sure that async jobs never overlap?
Answer: Chain them: keep the promise of the last job and attach each new one with then. Store a version that cannot fail as the new last, so that one error does not block the queue, and return the original promise to the caller.
