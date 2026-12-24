---
title: Rendering, performance and memory
level: advanced
---

## How the browser draws a page
A page feels smooth when the browser can draw a new picture, a **frame**, about 60 times per second. That leaves some 16 milliseconds for everything: your JavaScript and the browser's own work. To stay inside this time, you need to know what the browser does after your code has changed something.

### From HTML to pixels

1. HTML is read into the **DOM**, and CSS into a similar tree of rules.
2. **Style**: the browser finds out which rules apply to each element.
3. **Layout**: it calculates the size and position of each visible element. This step is also called reflow.
4. **Paint**: it draws text, colors, borders and shadows into layers.
5. **Composite**: it puts the layers together on the screen, often with the graphics chip.

A change does not always need every step.

| You change | Steps that run again |
|---|---|
| `width`, `height`, `top`, `font-size`, text, new elements | layout, paint, composite |
| `color`, `background`, `box-shadow` | paint, composite |
| `transform`, `opacity` | often only composite |

So move and fade things with `transform` and `opacity`. An animation of `left` or `height` asks for a new layout in every frame, and one element can move many others.

### Layout on demand

The browser is lazy. If you change ten styles, it waits and does one layout at the end. But if you **read** a size after a change, it must do the layout at once, because you want a correct answer. Reading and writing in turns inside a loop forces one layout per turn. This is called **layout thrashing**.

```javascript
// Slow: a read after each write forces a layout every time.
for (const box of boxes) {
  const width = container.offsetWidth;
  box.style.width = `${width / 2}px`;
}

// Fast: read first, then write.
const width = container.offsetWidth;
for (const box of boxes) {
  box.style.width = `${width / 2}px`;
}
```

Properties that force a layout when something has changed include `offsetWidth`, `offsetTop`, `clientHeight`, `scrollTop`, and the calls `getBoundingClientRect()` and `getComputedStyle(...)` when you read a size from it.

The idea is easy to see in a small model that counts layouts:

```javascript
class Page {
  layouts = 0;
  #dirty = false;
  write() {
    this.#dirty = true;
  }
  read() {
    if (this.#dirty) this.layouts += 1;
    this.#dirty = false;
    return 100;
  }
}
const mixed = new Page();
for (let i = 0; i < 50; i++) {
  mixed.read();
  mixed.write();
}
const batched = new Page();
for (let i = 0; i < 50; i++) batched.read();
for (let i = 0; i < 50; i++) batched.write();
batched.read();
console.log(mixed.layouts, batched.layouts);
```

Output:
```text
49 1
```

### Animation with the right clock

For movement, use CSS transitions and animations when you can. When JavaScript must calculate each step, use `requestAnimationFrame`. It calls you once before each frame and stops while the tab is hidden. A `setInterval` does not know about frames, so it draws twice in one frame and never in the next.

```javascript
function slide(element, distance, duration) {
  let start;
  function step(now) {
    start ??= now;
    const part = Math.min((now - start) / duration, 1);
    element.style.transform = `translateX(${part * distance}px)`;
    if (part < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}
```

The function receives the present time. The position is worked out from the time that has passed and not from the number of calls, so the speed is the same on a screen with 60 and with 120 frames per second.

Some people get sick from motion. Check `matchMedia("(prefers-reduced-motion: reduce)").matches` and skip large movements then.

### Watching without listening to scroll

Two jobs used to need a scroll or resize listener that measured elements again and again. The browser now offers **observers**, which call you only when something changes.

```javascript
const observer = new IntersectionObserver(
  (entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.src = entry.target.dataset.src;
      observer.unobserve(entry.target);
    }
  },
  { rootMargin: "200px" },
);
document.querySelectorAll("img[data-src]").forEach((img) => observer.observe(img));
```

`IntersectionObserver` tells you when an element comes into view, here 200 pixels before. It serves for late loading and endless lists. For plain images, the attribute `loading="lazy"` is enough. `ResizeObserver` reports a new size of an element, and `MutationObserver` reports changes of the DOM.

### Many elements

Each element costs memory and time in style and layout. A table of 20,000 rows is slow however clever the code is. Show pages of results, or draw only the rows that are visible and replace them during scrolling. This is called **virtual scrolling**. The CSS rule `content-visibility: auto` lets the browser skip the drawing of parts that are far away.

### Exercise

This code sets all cards to the height of the tallest one and is slow with many cards. Explain why and rewrite it.

```javascript
for (const card of cards) {
  let tallest = 0;
  for (const other of cards) tallest = Math.max(tallest, other.offsetHeight);
  card.style.height = `${tallest}px`;
}
```

### Solution

After the first height is written, each reading of `offsetHeight` forces a new layout. The inner loop also repeats the same measurement for every card. Measure once, then write.

```javascript
const heights = cards.map((card) => card.offsetHeight);
const tallest = heights.reduce((max, height) => Math.max(max, height), 0);
for (const card of cards) card.style.height = `${tallest}px`;
```

This needs one layout for the reading and one for the drawing. The best solution needs no JavaScript: a CSS grid gives the cards of one row the same height by itself.

### Key points

- The steps are style, layout, paint and composite. `transform` and `opacity` can usually skip the first expensive ones.
- Reading a size after a change forces a layout, so read first and write later.
- Use `requestAnimationFrame` for animation, and calculate from the time passed.
- Use `IntersectionObserver` and `ResizeObserver` instead of measuring in scroll listeners.

### Questions

Question: What is layout thrashing and how do you avoid it?
Answer: Code reads a layout value, such as offsetHeight, after changing styles, again and again. Each read forces the browser to calculate the layout at once. Do all reads first and all writes afterwards, so that one layout is enough.

Question: Why is animating transform better than animating left or top?
Answer: Changing left or top needs a new layout and paint in each frame, and may move other elements. A transform can usually be applied when the layers are put together, often on the graphics chip, so the main thread has much less work.

Question: Why use requestAnimationFrame instead of setInterval for animation?
Answer: It runs in step with the drawing of frames, so no work is wasted and no frame is missed by bad timing. It also pauses in hidden tabs, and it passes the time, so the speed does not depend on the screen.

Question: How would you show a list of 50,000 rows?
Answer: Not all at once. Load and show pages, or use virtual scrolling, where only the visible rows and a few around them exist in the DOM. Searching and sorting may still work on the full data in memory.

## Keeping the main thread free
The main thread runs your code, handles input and does most of the drawing work. While one long task runs, nothing else can happen. The user clicks and the page does not answer. A task over 50 milliseconds is called a **long task**, because a delay above roughly 100 milliseconds is noticed.

First ask whether the work is needed at all, or can be made smaller with a better algorithm. A `Map` in place of a search inside a loop often makes the problem disappear. If the work stays large, there are two ways: cut it into pieces, or move it to another thread.

### Cutting work into pieces

Work for a few milliseconds, give control back so that clicks and drawing get their turn, then go on.

```javascript
const giveWay = () => new Promise((resolve) => setTimeout(resolve, 0));

async function processAll(items, work, { budget = 8, signal } = {}) {
  let sliceStart = performance.now();
  for (const item of items) {
    work(item);
    if (performance.now() - sliceStart > budget) {
      await giveWay();
      signal?.throwIfAborted();
      sliceStart = performance.now();
    }
  }
}
let sum = 0;
let clicked = false;
setTimeout(() => (clicked = true), 0);
await processAll([1, 2, 3], (n) => {
  const until = performance.now() + 10;
  while (performance.now() < until);
  sum += n;
});
console.log(sum, "a timer could run in between:", clicked);
```

Output:
```text
6 a timer could run in between: true
```

It matters that `giveWay` uses a **task**. If it returned `Promise.resolve()`, the rest would run as a microtask, and no click or drawing would come in between. Current browsers built for this offer `scheduler.yield()`, which continues sooner than a timer. Test that it exists and fall back to the timer.

For work that can wait, such as sending statistics, `requestIdleCallback`, where the browser has it, calls you when there is nothing better to do.

### Web workers

A **web worker** runs a script on another thread, with its own memory and its own event loop. It cannot touch the DOM. The two sides talk by sending messages.

```javascript
// main.js
const worker = new Worker(new URL("./stats.js", import.meta.url), {
  type: "module",
});
worker.addEventListener("message", (event) => showStats(event.data));
worker.addEventListener("error", (event) => report(event.message));
worker.postMessage({ rows });

// stats.js
self.addEventListener("message", (event) => {
  const { rows } = event.data;
  self.postMessage(calculate(rows));
});
```

The data is **copied** with the same method as `structuredClone`. So functions and DOM elements cannot be sent, and very large objects cost time. An `ArrayBuffer`, a block of raw bytes, can be handed over without a copy: `postMessage(buffer, [buffer])`. After that, the sender can no longer use it. Real shared memory exists as `SharedArrayBuffer`, but the page needs special security headers for it, and you must handle the coordination yourself.

Starting a worker takes time and memory. Keep one alive for repeated work, and do not start one for a job of two milliseconds. Good candidates are reading large files, image processing, searching big data and encryption.

There are related tools with other purposes. A **service worker** stands between your page and the network, and can answer requests from a cache, so a site works offline. A **shared worker** is one worker for several tabs. Node.js has `worker_threads` for heavy calculation in a server.

### async does not help with calculation

This is a common misunderstanding:

```javascript
async function heavy() {
  let total = 0;
  for (let i = 0; i < 1e6; i++) total += i;
  return total;
}
const order = [];
const promise = heavy();
order.push("after the call");
promise.then(() => order.push("then"));
await promise;
console.log(order);
```

Output:
```text
[ 'after the call', 'then' ]
```

It looks as if `heavy` ran in the background. It did not. There is no `await` in it, so the whole loop ran **before** "after the call" was added. `async` helps with waiting and not with calculating.

### Answering the user quickly

Even when work takes long, the page can react at once:

1. Show the reaction first: press the button in, show a loading sign.
2. Let the browser draw it. Wait for a frame and then a task: `requestAnimationFrame(() => setTimeout(doWork, 0))`.
3. Then do the work, in pieces.

If you change the DOM and start a long loop in the same task, the change is not seen until the loop ends, because drawing happens only between tasks.

For input that comes quickly, such as typing in a filter, do not start work for each letter. Wait for a short pause. That is the debounce helper from a later chapter.

### Exercise

A page filters 200,000 rows on every key press, and typing feels slow. Name three improvements, from the simplest to the largest.

### Solution

- Wait for a pause of about 150 milliseconds before filtering, and show only the first 100 matches. Drawing thousands of rows is often the slowest part.
- Make the search cheaper: prepare each row's text in lower case once, and if the new word only extends the old one, search in the last result instead of all rows.
- Move the data and the search into a worker, send only the word, and get back the matching rows. Number the requests, and ignore answers that are older than the last question.

Measure after each step, because the first one may be enough.

### Key points

- A task over 50 milliseconds makes the page feel slow, since nothing can interrupt it.
- To give way, end the task with a timer or `scheduler.yield()`. A microtask is not enough.
- A worker runs on another thread, has no DOM access and receives copies of data.
- `async` does not move calculation off the main thread.

### Questions

Question: Does making a function async stop it from blocking the page?
Answer: No. The code still runs on the main thread, and the part before the first await runs at once. Only waiting is without blocking. Heavy calculation must be split into tasks or moved to a worker.

Question: What can a web worker not do, and how does it exchange data with the page?
Answer: It has no access to the DOM or to window. It exchanges messages with postMessage, and the data is copied with the structured clone method. An ArrayBuffer can be transferred without copying, and then the sender loses it.

Question: You show a loading sign and then start a long calculation, but the sign never appears. Why?
Answer: Both happen in the same task, and the browser draws only between tasks. The sign becomes visible after the calculation, when it is removed again. Let the browser draw first, or run the calculation in a worker.

Question: Why does splitting work with Promise.resolve().then not keep the page responsive?
Answer: Promise callbacks are microtasks, and all of them run before the browser handles input or draws. The pieces run directly after each other. Use a real task, for example a timer, between them.

## Measuring speed and how engines run code
Do not guess where a program is slow. Even experts guess wrong. Measure, change one thing, and measure again.

### What to measure

There are three different questions, and each has its own tool.

| Question | Tool |
|---|---|
| Is the page slow to load? | Network panel, Lighthouse report |
| Is it slow to react? | Performance panel: long tasks, layout, paint |
| Is one function slow? | `performance.now()`, a CPU profile |

Three numbers, the **Core Web Vitals**, describe what users feel:

- **LCP** (Largest Contentful Paint): when the largest visible piece of content appeared. Good is up to 2.5 seconds.
- **INP** (Interaction to Next Paint): how long the page needs to show a reaction to input. Good is up to 200 milliseconds.
- **CLS** (Cumulative Layout Shift): how much the content jumps while it loads. Good is up to 0.1. Give images a `width` and `height`, so that their space is kept free.

Your own computer is fast and near the server. Use the settings of the developer tools to slow down the processor and the network, and collect numbers from real users if you can.

### Loading less

For most pages the largest gain is to send less JavaScript. Every script must be downloaded, read, compiled and run.

- Look at the size report of your bundler. Often one library is half of the total.
- Load rarely used parts with `import()`: a chart, an editor, the admin pages.
- Give files names that contain a hash of the content and let browsers keep them for a year. A new version gets a new name.
- Use `defer` or modules, so that scripts do not hold up the page. Load the most important image early and the ones further down late.

### How an engine runs JavaScript

An engine first turns your source into a compact form called **bytecode** and runs that. While it runs, it counts which functions are called often and which types they see. Such **hot** functions are compiled to fast machine code by a **just-in-time compiler** (JIT). The fast code depends on guesses, such as "`a` and `b` were always numbers". If a guess turns out wrong, the engine throws the fast code away and goes back to the slow form. This is called **deoptimization**.

Property access has a similar trick. Engines give each object a hidden description of its properties and their order, often called its **shape** or hidden class. Objects made in the same way share one shape. The engine remembers where a property was found for a shape and can jump right to it the next time.

What follows for your code is simple, and it is good style anyway:

- Give objects of one kind the same properties, in the same order, from the start. Use a class or one function that creates them. Set a missing value to `null` and do not leave the property out.
- Call a function with the same types of arguments.
- Do not use `delete` on objects in hot code. Set the value to `undefined`, or use a `Map`.
- Keep arrays without holes and with one kind of value.

```javascript
const createPoint = (x, y, label = null) => ({ x, y, label });
const points = [createPoint(1, 2), createPoint(3, 4, "B")];
console.log(points.map((point) => Object.keys(point).join()));
```

Output:
```text
[ 'x,y,label', 'x,y,label' ]
```

These details matter in code that runs millions of times. Elsewhere, write what is clear.

### Algorithms first

A better method beats any small trick. This example counts steps instead of time, so its result is the same on every computer:

```javascript
const size = 2000;
const left = Array.from({ length: size }, (_, i) => i * 2);
const right = Array.from({ length: size }, (_, i) => i * 3);

let slowSteps = 0;
const slow = left.filter((value) => {
  return right.some((other) => {
    slowSteps += 1;
    return other === value;
  });
});
let fastSteps = 0;
const lookup = new Set(right);
const fast = left.filter((value) => {
  fastSteps += 1;
  return lookup.has(value);
});
console.log(slow.length === fast.length, slowSteps, fastSteps);
```

Output:
```text
true 3110889 2000
```

### Measuring one function

`performance.now()` gives the time in milliseconds with fractions. Do not trust one run. The first runs are slow because the engine has not optimized yet, and later the engine may remove work whose result is never used. Run the function many times, use its result, repeat the whole test and take the middle value.

`performance.mark("a")` and `performance.measure("load", "a", "b")` put your own names into the recording of the Performance panel.

### Reading a profile

Record in the Performance panel while you do the slow action. Look for long yellow blocks, which are JavaScript, and for purple ones, which are layout. The width is time. Follow the widest block down to the function that takes the time itself (its **self time**). In Node.js, `node --cpu-prof app.js` writes a profile that the same tool can open.

### Exercise

A function removes repeated users from a list of 50,000 with `users.filter((u, i) => users.findIndex((x) => x.id === u.id) === i)`. What is wrong, and what do you write instead?

### Solution

For each user, `findIndex` walks through the list from its start. That is up to 50,000 times 50,000 steps, more than a billion on average for unique users. A `Map` or `Set` of ids needs one pass:

```javascript
function uniqueById(users) {
  const seen = new Set();
  return users.filter((user) => {
    if (seen.has(user.id)) return false;
    seen.add(user.id);
    return true;
  });
}
console.log(uniqueById([{ id: 1 }, { id: 2 }, { id: 1 }]));
```

Output:
```text
[ { id: 1 }, { id: 2 } ]
```

### Key points

- Measure first, change one thing, and measure again on a slow device.
- LCP is about loading, INP about reacting and CLS about jumping content.
- Sending less JavaScript is usually the largest gain for loading.
- Engines compile hot functions using guesses about types and shapes, so keep both steady.
- A better algorithm beats small tricks.

### Questions

Question: What are LCP, INP and CLS?
Answer: LCP is the time until the largest visible content is shown. INP measures how long the page takes to show a reaction to user input. CLS measures how much content moves unexpectedly while loading. Together they describe loading, responsiveness and visual stability.

Question: What does a just-in-time compiler do in a JavaScript engine?
Answer: It watches which functions run often and compiles them to machine code that is specialized for the types it has seen. If other types appear later, that code is thrown away and the function runs in the slower form again, which is called deoptimization.

Question: Why is it good to create objects with the same properties in the same order?
Answer: The engine then gives them the same hidden shape. Code that reads their properties can remember the position for that shape and skip the search. Mixed shapes in a hot function make property access slower.

Question: A page takes eight seconds to load on a phone. How do you start?
Answer: Record the loading with a slowed network and processor, and see what takes the time: the server, large images, or JavaScript. Then attack the largest part, for example by splitting the bundle, compressing images or removing a heavy library, and measure again.

## Garbage collection and memory leaks
JavaScript frees memory by itself. The **garbage collector** looks from time to time for objects that the program can no longer reach, and gives their memory back. You never free memory by hand, but you can still fill it by accident.

### Reachable or not

The collector starts at the **roots**: global variables, the variables of functions that are running, and things the browser itself holds, such as active timers and the DOM. It follows every reference from there. What it can reach stays. All the rest is garbage. This method is called **mark and sweep**.

Two objects that only refer to each other are garbage too, if nothing else reaches them. Circles are not a problem.

Most objects die young, such as the small arrays inside a `map` chain. So engines keep new objects in a small area that they clean often and quickly, and move survivors to a larger area that is cleaned less often. This is called generational collection. A collection can pause your program for a short time, so creating fewer objects in very hot code makes it smoother.

### What a leak is

A **memory leak** is an object that you do not need any more but that is still reachable. The collector cannot know that you will not use it. In a page that stays open all day, small leaks add up.

| Cause | Cure |
|---|---|
| a listener on `window` or `document` that is never removed | `removeEventListener`, or a signal |
| `setInterval` that is never cleared | `clearInterval` when the view closes |
| a cache in a `Map` or object without a limit | a limit on size or age, or a `WeakMap` |
| DOM elements removed from the page but kept in a variable | set the variable to `null` |
| a long-lived closure that can reach large data | keep only the part that is needed |
| growing global arrays, such as a log | cut off old entries |

A typical case: a view is opened and closed many times, and each time it registers a listener on `window`.

```javascript
class Bus extends EventTarget {
  count = 0;
  addEventListener(type, fn, options) {
    this.count += 1;
    options?.signal?.addEventListener("abort", () => (this.count -= 1));
    super.addEventListener(type, fn, options);
  }
}
const page = new Bus();

function openLeaky() {
  const rows = new Array(1000).fill("data");
  page.addEventListener("resize", () => rows.length);
}
function openClean() {
  const controller = new AbortController();
  const rows = new Array(1000).fill("data");
  page.addEventListener("resize", () => rows.length, {
    signal: controller.signal,
  });
  return () => controller.abort();
}
for (let i = 0; i < 3; i++) openLeaky();
console.log("still registered:", page.count);
for (let i = 0; i < 3; i++) openClean()();
console.log("still registered:", page.count);
```

Output:
```text
still registered: 3
still registered: 3
```

The leaky version leaves one listener per opening, and each one keeps its thousand rows alive. The clean version returns a function that removes everything, so the count does not grow. Give each part of your program that opens something a matching way to close it.

### Weak references

A `WeakMap` holds its keys **weakly**: it does not keep them alive. When nothing else can reach the key, the entry disappears together with its value. That suits data about objects whose life you do not control.

```javascript
const sizes = new WeakMap();
function measure(element) {
  if (!sizes.has(element)) {
    sizes.set(element, { area: element.width * element.height });
  }
  return sizes.get(element);
}
let box = { width: 4, height: 5 };
console.log(measure(box).area, measure(box) === measure(box));
box = null; // the object and its entry can now be collected
```

Output:
```text
20 true
```

You cannot list or count the entries, because their number depends on when the collector last ran. `WeakSet` is the same for "have I seen this object". `WeakRef` gives a weak reference to one object, and `FinalizationRegistry` calls you some time after an object was collected. You cannot know when, or even whether, this happens. Never put important cleanup there.

### A cache with a limit

A `Map` remembers the order of its keys, which makes a small **LRU cache** easy. LRU means that the entry that was **least recently used** goes first.

```javascript
class LruCache {
  #map = new Map();
  constructor(limit) {
    this.limit = limit;
  }
  get(key) {
    if (!this.#map.has(key)) return undefined;
    const value = this.#map.get(key);
    this.#map.delete(key);
    this.#map.set(key, value);
    return value;
  }
  set(key, value) {
    this.#map.delete(key);
    this.#map.set(key, value);
    if (this.#map.size > this.limit) {
      this.#map.delete(this.#map.keys().next().value);
    }
  }
  keys() {
    return [...this.#map.keys()];
  }
}
const cache = new LruCache(2);
cache.set("a", 1);
cache.set("b", 2);
cache.get("a");
cache.set("c", 3);
console.log(cache.keys(), cache.get("b"));
```

Output:
```text
[ 'a', 'c' ] undefined
```

Reading "a" moved it to the end, so "b" was the oldest when the limit was passed. `keys().next().value` is the first key, which is the oldest. This is a common interview task.

### Finding a leak

1. Open the Memory panel and take a **heap snapshot**, a list of all objects.
2. Do the suspicious action several times, for example open and close a window ten times.
3. Press the button that forces a collection and take a second snapshot.
4. Compare the two. If ten more of your view objects exist, they leak.
5. Select one and read its **retainers**, the chain of references that keeps it alive. The end of that chain is the mistake.

Search the snapshot for "Detached" to find DOM elements that are no longer on the page. In Node.js, watch `process.memoryUsage().heapUsed` over time, and start with `node --inspect` to use the same tools.

> Memory that rises is not always a leak. The collector waits until it is worth the work. A leak shows as a line that keeps rising **after** each collection.

### Exercise

A chat page keeps `const messagesByUser = new Map()` with user objects as keys and arrays of messages as values. After hours it is very large. Give two different repairs and say when each is right.

### Solution

If the messages are only needed while the user object is used elsewhere, for example in the list of people who are online, use a `WeakMap`. Entries then disappear with the user. If the page needs to look users up again later, or to loop over them, a `WeakMap` cannot do it. Use a `Map` with the user id as key and a limit, such as the last 50 messages per user and the last 100 users, and load older ones from the server when needed.

### Key points

- The collector removes objects that cannot be reached from the roots, including circles.
- A leak is an object that is no longer needed but still reachable.
- The usual causes are listeners, timers, caches without a limit, and kept DOM elements.
- `WeakMap` does not keep its keys alive and cannot be looped over.
- Compare heap snapshots before and after a repeated action, and read the retainers.

### Questions

Question: How does garbage collection in JavaScript decide what to remove?
Answer: It starts from roots such as global variables and running functions and marks everything that can be reached. Objects that are not marked are removed. Because reachability counts, and not the number of references, two objects that only refer to each other are removed too.

Question: You store extra data about objects in a Map and memory keeps growing. Why does a WeakMap help?
Answer: A Map holds a strong reference to each key, so the objects stay reachable for as long as the Map does. A WeakMap does not keep its keys alive, so once nothing else refers to an object, it and its data can be collected.

Question: What are common causes of memory leaks in a page that stays open?
Answer: Listeners on window or document and intervals that are never removed, caches without a limit, references to removed DOM elements, and long-lived closures that can reach large data. All of them keep objects reachable that nobody needs.

Question: How do you find the source of a leak?
Answer: Take a heap snapshot, repeat the suspicious action several times, force a collection and take a second snapshot. Compare them for objects that increased in number. The retainers of one of them show which reference keeps it alive.
