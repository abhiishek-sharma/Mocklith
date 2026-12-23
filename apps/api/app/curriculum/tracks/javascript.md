---
title: JavaScript
group: languages
summary: Understand scope, objects and promises, then the event loop and memory behind real applications.
aliases: JS, ECMAScript, ES6, Vanilla JS
---

# Basic

## Block scope with let and const
`let` and `const` create variables that live only inside the nearest pair of braces. `const` stops you from assigning the name again, but an object it points at can still change. The old `var` ignores blocks and belongs to the whole function, and reading it before its line gives `undefined` instead of an error. Reading a `let` or `const` before its line throws a `ReferenceError`, which shows the mistake at once. Use `const` by default, `let` when the value must change, and avoid `var` in new code.

```javascript
const user = { name: "Mina" };
user.name = "Omar";
console.log(user.name);

if (true) {
  var leaked = "var ignores the block";
  let kept = "let stays inside";
}
console.log(leaked);
console.log(typeof kept);
```

Output:
```text
Omar
var ignores the block
undefined
```

Question: A const object can still have its properties changed. What does const actually protect?
Answer: It protects the name, not the object. You cannot assign a different value to that name, but the object it points at stays mutable unless you freeze it.

## Strict equality and type coercion
`===` compares without changing types, so values of different types are never equal. `==` may convert the values first, and its rules are hard to remember: `"" == 0` is true. Use `===` nearly always. Coercion also happens in conditions. The falsy values you meet are `false`, `0`, `""`, `null`, `undefined` and `NaN`, and nearly everything else is truthy, including an empty array. This makes `||` a trap for defaults, because it also replaces a valid `0`. Use `??`, which replaces only `null` and `undefined`.

```javascript
console.log("" == 0, "" === 0);
console.log(Boolean([]), Boolean(""));

const retries = 0;
console.log(retries || 3);
console.log(retries ?? 3);
console.log(NaN === NaN, Number.isNaN(NaN));
```

Output:
```text
true false
true false
3
0
false true
```

Question: A setting may be 0. Why is settings.retries || 3 a bug, and what should you write?
Answer: The || operator uses the right side for every falsy value, so a valid 0 is replaced by 3. Use ??, which falls back only when the value is null or undefined.

## Objects are shared and spread copies one level
Assigning an object, or passing it to a function, shares the same object. Two objects with the same content are not `===`, because that compares identity. The spread syntax `{ ...original }` makes a new object, but it copies one level only. Nested objects inside it are still shared, so changing them changes the original too. `structuredClone` makes a deep copy of plain data, including dates and maps, but it cannot copy functions. This matters in user interface libraries that decide what changed by comparing object identity.

```javascript
const order = { id: 1, address: { city: "Pune" } };
const shallow = { ...order };
const deep = structuredClone(order);

shallow.id = 2;
shallow.address.city = "Delhi";

console.log(order.id, order.address.city);
console.log(deep.address.city);
console.log({ a: 1 } === { a: 1 });
```

Output:
```text
1 Delhi
Pune
false
```

Question: You copied an object with spread, changed a nested field in the copy, and the original changed too. Why?
Answer: Spread copies only the top level. The nested object was not copied, so both objects hold a reference to the same one. Copy the nested part as well, or use structuredClone.

## Array methods map, filter and reduce
These methods replace most loops over arrays. `map` returns a new array with each item changed. `filter` returns a new array with the items that pass a test. `reduce` combines all items into one result, such as a total or a lookup object. None of them changes the original array by itself. Always give `reduce` a starting value, because without one it throws on an empty array. Watch out for `sort`: it changes the array in place and compares items as text by default, so numbers need a compare function. `toSorted` returns a new array instead.

```javascript
const cart = [
  { name: "pen", price: 2 },
  { name: "bag", price: 40 },
  { name: "lamp", price: 25 },
];
const names = cart.filter((item) => item.price > 20).map((item) => item.name);
const total = cart.reduce((sum, item) => sum + item.price, 0);
console.log(names, total);
console.log([10, 9, 1].sort());
console.log([10, 9, 1].sort((a, b) => a - b));
```

Output:
```text
[ 'bag', 'lamp' ] 67
[ 1, 10, 9 ]
[ 1, 9, 10 ]
```

Question: Why does sorting the numbers 10, 9 and 1 with plain sort() put 10 before 9?
Answer: Without a compare function, sort turns the items into strings and compares them as text, and "10" comes before "9". Pass a function such as (a, b) => a - b to compare them as numbers.

# Intermediate

## Closures remember variables
A function keeps access to the variables around it, even after the outer function has returned. That pair of function and variables is a closure. It gives you private state: nothing outside can touch `count` below except through the returned function. Closures hold the variable itself, not a copy of its value at that time. That explains a famous bug. A loop with `var` has one shared variable, so callbacks that run later all see its final value. `let` in a `for` loop creates a new variable for each turn.

```javascript
function makeCounter() {
  let count = 0;
  return () => ++count;
}
const first = makeCounter();
const second = makeCounter();
first();
console.log(first(), second());

const withVar = [];
const withLet = [];
for (var i = 0; i < 3; i++) withVar.push(() => i);
for (let j = 0; j < 3; j++) withLet.push(() => j);
console.log(withVar.map((f) => f()));
console.log(withLet.map((f) => f()));
```

Output:
```text
2 1
[ 3, 3, 3 ]
[ 0, 1, 2 ]
```

Question: Callbacks created in a var loop all print the last value. Why, and how does let fix it?
Answer: The closures share one var variable, and it holds the final value by the time they run. With let, each turn of the loop gets its own variable, so each callback remembers a different one.

## How this gets its value
For a normal function, `this` is decided by how you call it, not where you wrote it. In `counter.read()` it is `counter`. Call the same function on its own and `this` is `undefined` in strict mode, which includes all modules and class bodies. That is why passing `obj.method` as a callback often breaks. You can fix the value with `bind`, or choose it for one call with `call`. Arrow functions have no `this` of their own. They use the one from the code around them, which makes them good callbacks and poor object methods.

```javascript
const counter = {
  count: 2,
  read() {
    return this.count;
  },
};
const detached = counter.read;
console.log(counter.read());
try {
  detached();
} catch (error) {
  console.log(error.name);
}
console.log(detached.call({ count: 9 }));
console.log(counter.read.bind(counter)());
```

Output:
```text
2
TypeError
9
2
```

Question: You pass user.save as a click handler and inside it this is no longer the user. Why, and what are two ways to fix it?
Answer: The value of this depends on the call, and the handler is not called as user.save(). Pass user.save.bind(user), or an arrow function that calls user.save().

## Promises and async functions
A promise is an object for a result that will come later. It is pending, then becomes fulfilled with a value or rejected with an error, and never changes again. An `async` function always returns a promise. `await` pauses only that function until the promise settles, so other code keeps running, and a rejection becomes an exception you can catch with `try`. Two mistakes are common. If you forget `await`, you get a promise instead of the value, and errors escape your `try`. Also, `forEach` ignores returned promises, so it does not wait. Use a `for...of` loop there.

```javascript
const load = async (id) => {
  if (id < 0) throw new Error("bad id");
  return `user ${id}`;
};

console.log(load(1) instanceof Promise);
console.log(await load(1));
try {
  await load(-1);
} catch (error) {
  console.log("caught", error.message);
}
```

Output:
```text
true
user 1
caught bad id
```

Question: Why does a try block not catch the error when you call an async function inside it without await?
Answer: The call returns a promise at once and the try block finishes. The error arrives later as a rejection of that promise. With await, the rejection is thrown at that line, so catch receives it.

## Prototypes sit behind classes
Nearly every object has a hidden link to another object, its prototype. When you read a property that the object lacks, JavaScript looks on the prototype, then on that object's prototype, until the chain ends. The `class` syntax is built on this: methods are stored once on `Counter.prototype` and shared by all instances, while fields are created on each instance. So a method costs memory once, and an arrow function in a field costs memory per object. Avoid adding methods to built-in prototypes such as `Array.prototype`, because every piece of code on the page would see the change.

```javascript
class Animal {
  constructor(name) {
    this.name = name;
  }
  speak() {
    return `${this.name} makes a sound`;
  }
}
class Dog extends Animal {}

const rex = new Dog("Rex");
console.log(rex.speak());
console.log(Object.hasOwn(rex, "name"), Object.hasOwn(rex, "speak"));
console.log(Object.getPrototypeOf(rex) === Dog.prototype);
```

Output:
```text
Rex makes a sound
true false
true
```

Question: You create a thousand Dog objects. How many copies of the speak method exist, and how does each dog find it?
Answer: One. It lives on Animal.prototype. A dog does not have the method itself, so the lookup follows the prototype chain from the dog to Dog.prototype and then Animal.prototype.

# Advanced

## The event loop, tasks and microtasks
JavaScript runs your code on one thread, one task at a time. Timers, clicks and network events add tasks to a queue. Promise callbacks go to a separate microtask queue, which is emptied completely after the current code finishes and before the next task starts. So a promise callback runs before a zero delay timer. The order has a cost: microtasks that keep adding microtasks block timers, input and drawing, just as a long loop does. Split long work into tasks, or move it to a worker. A timer delay is a minimum, not a promise of exact time.

```javascript
console.log("script start");
setTimeout(() => console.log("timer"), 0);
Promise.resolve()
  .then(() => console.log("microtask 1"))
  .then(() => console.log("microtask 2"));
queueMicrotask(() => console.log("microtask 3"));
console.log("script end");
```

Output:
```text
script start
script end
microtask 1
microtask 3
microtask 2
timer
```

Question: Why does a promise callback run before a setTimeout callback with a delay of zero?
Answer: Promise callbacks are microtasks, and the microtask queue is emptied as soon as the running code finishes. The timer callback is a separate task, which can start only after that.

## Running async work together safely
Awaiting calls one after another makes their waiting times add up. Start independent work first, then wait for all of it with `Promise.all`. It keeps the results in the order you passed them and rejects as soon as one fails, but the other operations keep running, because a promise cannot be cancelled. Use `Promise.allSettled` when you want every result, good or bad. To stop work, pass an `AbortSignal` to functions that support it, such as `fetch`. Starting thousands of requests at once can overload a server, so put a limit on how many run together.

```javascript
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const task = async (name, ms, fails = false) => {
  await wait(ms);
  if (fails) throw new Error(`${name} failed`);
  return name;
};

console.log(await Promise.all([task("a", 40), task("b", 10)]));

const results = await Promise.allSettled([task("c", 10), task("d", 5, true)]);
for (const result of results) {
  console.log(result.status, result.value ?? result.reason.message);
}
```

Output:
```text
[ 'a', 'b' ]
fulfilled c
rejected d failed
```

Question: One of five requests in Promise.all fails. What do you receive, and what happens to the other four?
Answer: You receive a rejection with that error straight away. The other requests are not cancelled and run to the end, but their results are ignored. Use allSettled to keep every result, or an AbortSignal to stop the rest.

## Memory leaks and weak references
The garbage collector frees objects that can no longer be reached from the running program. A leak is therefore an object you no longer need but still reach. Typical causes are event listeners and timers that are never removed, a `Map` used as a cache with no limit, and closures that keep large data. Remove listeners when a view closes and give caches a size limit. A `WeakMap` lets you attach data to an object without keeping that object alive. You cannot loop over it or ask its size, because its content depends on when collection happens. To find a leak, compare heap snapshots taken before and after repeating an action.

```javascript
const details = new WeakMap();

function visit(user) {
  const count = (details.get(user) ?? 0) + 1;
  details.set(user, count);
  return count;
}

let user = { name: "Mina" };
visit(user);
console.log(visit(user));
user = null; // The object and its entry can now be collected.
```

Output:
```text
2
```

Question: You store extra data about objects in a Map and memory keeps growing. Why does a WeakMap help?
Answer: A Map holds a strong reference to each key, so the objects stay reachable for as long as the Map does. A WeakMap does not keep its keys alive, so once nothing else refers to an object, it and its data can be collected.

## ES modules and CommonJS
ES modules use `import` and `export`, and they are the standard in browsers and Node.js. Imports are resolved before any code runs, so tools can see which exports are used and drop the rest, which is called tree shaking. An import is a live, read-only view of the exported variable, so you see later changes to it. CommonJS uses `require`, a normal function call that returns the current value of `module.exports`. Both cache a module, so its code runs once. Circular imports are the trap: one side may run before the other has set its exports. Move the shared part to a third module.

```javascript
// counter.mjs
export let count = 0;
export const increase = () => {
  count += 1;
};

// main.mjs
import { count, increase } from "./counter.mjs";
increase();
console.log(count); // 1, because the import is a live view
```

Question: Why can a build tool remove unused exports from ES modules more reliably than from CommonJS modules?
Answer: Imports and exports are fixed syntax that can be read without running the code, so the tool knows what is used. In CommonJS, require is a function call and exports are built at run time, so the tool often cannot be sure.
