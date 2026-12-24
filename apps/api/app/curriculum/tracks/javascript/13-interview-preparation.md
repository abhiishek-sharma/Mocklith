---
title: Interview preparation
level: advanced
---

## Predicting output: a method and tricky programs
Many JavaScript interviews contain a short program and the question "what does this print?". The interviewer does not want a lucky guess. They want to hear how you think. So use a fixed method and speak while you do it.

### The method

1. **Read all declarations first.** Which names exist in each scope, and with which word were they declared? Look for hoisting and shadowing.
2. **Run the synchronous lines** from top to bottom. For each function call, ask how it is called, because that decides `this`.
3. **Write two lists** next to the program: microtasks (promise callbacks, code after `await`) and tasks (timers, events). Add to them as you meet such lines.
4. When the script ends, **empty the microtasks**, including new ones. Then take one task, empty the microtasks again, and go on.
5. For each strange operator, say the conversion rule: `+` with a string joins, other signs make numbers, `==` converts.

If you are not sure, say what you do know, and name the rule on which the answer depends. That is worth more than a silent correct answer.

### Program 1: scope and closures

```javascript
let x = 1;
const readers = [];
for (var i = 0; i < 2; i++) {
  let y = i;
  readers.push(() => `${x}${y}${i}`);
}
x = 5;
console.log(readers.map((read) => read()));
```

Output:
```text
[ '502', '512' ]
```

The functions run after the loop. `x` is one variable, and its value is now 5. `y` is declared with `let` in the body, so each turn has its own: 0 and 1. `i` is declared with `var`, so both functions share it, and it is 2 after the loop.

### Program 2: this

```javascript
const box = {
  size: 1,
  plain() {
    return this?.size;
  },
  arrow: () => typeof this,
  nested() {
    const inner = () => this.size;
    return inner();
  },
};
const { plain } = box;
console.log(box.plain(), plain(), box.arrow(), box.nested());
console.log((0, box.plain)(), box["plain"]());
console.log(plain.bind({ size: 7 }).call({ size: 9 }));
```

Output:
```text
1 undefined undefined 1
undefined 1
7
```

Go through the calls one by one.

- `box.plain()` has a dot, so `this` is `box`. `plain()` alone has none, so `this` is `undefined`, and `?.` avoids an error.
- `box.arrow()` has a dot, but an arrow function ignores the call. It sees the `this` of the module, which is `undefined`.
- `box.nested()` sets `this` to `box`, and the arrow function inside uses the same one.
- `(0, box.plain)` is an expression that gives only the function, without its object. Square brackets work like a dot.
- `bind` fixes `this` for good, so `call` cannot change it.

### Program 3: order of asynchronous code

```javascript
console.log("A");
setTimeout(() => console.log("B"), 0);
const promise = new Promise((resolve) => {
  console.log("C");
  resolve();
  console.log("D");
});
promise.then(() => {
  console.log("E");
  return Promise.reject(new Error("x"));
}).catch(() => console.log("F"));
(async () => {
  console.log("G");
  await promise;
  console.log("H");
})();
console.log("I");
```

Output:
```text
A
C
D
G
I
E
H
F
B
```

`resolve()` does not end the function, so `D` is printed. The synchronous part is A, C, D, G, I. Then the microtasks run in the order in which they were added: `E` was attached first and `H` second. The rejection made in `E` needs more turns of the microtask queue before `F`. The timer comes last.

### Program 4: conversion and equality

```javascript
console.log([] + {}, [1] == 1, [1, 2] == "1,2");
console.log("b" + "a" + +"a" + "a");
console.log(3 > 2 > 1, 1 < 2 < 3);
console.log(typeof typeof 1, !!"false" === !!"true");
console.log(0.1 * 3 === 0.3, 9007199254740992 + 1);
```

Output:
```text
[object Object] true true
baNaNa
false true
string true
false 9007199254740992
```

- `[]` becomes `""` and `{}` becomes `"[object Object]"`.
- `+"a"` is a conversion to a number, which gives `NaN`.
- `3 > 2` is `true`, and `true > 1` compares 1 with 1, so it is false. `1 < 2 < 3` compares 1 with 3.
- `typeof 1` is the string `"number"`, and the type of that is `"string"`.
- Both strings are not empty, so both are true.

### Program 5: objects, references and prototypes

```javascript
const a = { n: 1 };
const b = a;
a.x = { n: 2 };
const c = { ...a };
c.x.n = 3;
c.n = 9;
console.log(b.x.n, b.n);

function Item() {}
Item.prototype.tags = [];
const p = new Item();
const q = new Item();
p.tags.push("new");
q.tags = ["own"];
console.log(p.tags, q.tags, new Item().tags);

const keys = {};
keys[{ id: 1 }] = "first";
keys[{ id: 2 }] = "second";
console.log(keys);
```

Output:
```text
3 1
[ 'new' ] [ 'own' ] [ 'new' ]
{ '[object Object]': 'second' }
```

`b` is `a`. Spread is shallow, so `c.x` is the same inner object, while `c.n` belongs to the copy. `push` changes the shared array of the prototype, and the assignment to `q.tags` makes an own property. Object keys become the same text, so the second value replaces the first.

### Exercise

What does this program print?

```javascript
const list = [1, 2, 3];
list.forEach(async (n) => {
  if (n === 2) return;
  await null;
  console.log(n);
});
list[10] = 11;
console.log(list.length, list.filter(() => true).length);
```

### Solution

```text
11 4
1
3
```

`forEach` starts three async functions. The `return` ends only the call for 2. Both others stop at `await`, so the last line of the script prints first. Assigning to position 10 makes the length 11 and leaves holes, and `filter` skips holes, so four real items remain. Then the microtasks print 1 and 3.

### Key points

- Speak through a fixed order: declarations, synchronous lines, microtasks, tasks.
- Closures read the variable when they run, and `var` in a loop is one variable.
- The call decides `this`. Arrow functions use the surrounding one.
- `resolve()` does not stop a function, and the function given to `new Promise` runs at once.
- Chained comparisons compare a boolean with the next value.

### Questions

Question: What does [1] == 1 give, and why?
Answer: It gives true. With ==, an object compared with a primitive is first turned into a primitive. The array becomes the string "1", and then the string is turned into the number 1.

Question: Why does 3 > 2 > 1 give false?
Answer: The comparison runs from left to right. 3 > 2 is true, and then true > 1 turns true into 1. 1 > 1 is false. To test a range, write two comparisons joined with &&.

Question: Code after resolve() inside new Promise still runs. Is that a problem?
Answer: resolve only settles the promise and does not end the function. The lines after it run, and later calls of resolve or reject are ignored. Write return resolve(value) when the rest should not run.

Question: You do not know the answer to an output question. What do you do?
Answer: I go through the program aloud with the rules I am sure of, and I name the exact point where I am unsure. Then I say how I would check it, for example with a small test. This shows how I work, which is what the question is for.

## The coding round: building known functions
A second common task is "write your own version of ...". The function is small and well known, so the interviewer can watch how you work. Use the same steps every time.

1. **Ask.** Which inputs are possible? What should happen for an empty input or a wrong type? May I use the built in version of something related?
2. **Say an example** with its result, and one edge case.
3. **Write the simple version** and explain each part.
4. **Test it** with your example, line by line.
5. **Improve it**: edge cases, time and memory.

Keep talking. If you are silent for two minutes, nobody can help you when you take a wrong turn.

### map, filter and reduce

What makes a version complete is small: the callback receives the item, the position and the array, `reduce` may be called without a starting value, and holes are skipped.

```javascript
function reduce(list, fn, ...initial) {
  let index = 0;
  let result;
  if (initial.length > 0) {
    result = initial[0];
  } else {
    if (list.length === 0) throw new TypeError("empty list, no start value");
    result = list[0];
    index = 1;
  }
  for (; index < list.length; index++) {
    result = fn(result, list[index], index, list);
  }
  return result;
}
const map = (list, fn) =>
  reduce(list, (out, item, i) => {
    out.push(fn(item, i, list));
    return out;
  }, []);
console.log(reduce([1, 2, 3], (a, b) => a + b), map([1, 2], (n) => n * 2));
console.log(reduce([], (a, b) => a + b, 0), reduce([5], () => "never"));
```

Output:
```text
6 [ 2, 4 ]
0 5
```

The rest parameter `...initial` tells "no starting value" apart from "the starting value is `undefined`". This detail is what the interviewer hopes to see.

### bind

The new function must fix `this`, put the early arguments before the later ones, and still work with `new`.

```javascript
function bind(fn, self, ...early) {
  return function bound(...late) {
    if (new.target) return new fn(...early, ...late);
    return fn.call(self, ...early, ...late);
  };
}
function tell(greeting, mark) {
  return `${greeting} ${this.name}${mark}`;
}
console.log(bind(tell, { name: "Mina" }, "Hi")("!"));
function Point(x, y) {
  this.x = x;
  this.y = y;
}
const FromZero = bind(Point, null, 0);
console.log(new FromZero(5));
```

Output:
```text
Hi Mina!
Point { x: 0, y: 5 }
```

`new.target` is set when a function is called with `new`. The bound `this` is then ignored, as in the real `bind`. How do you write `call` itself? Put the function on the object under a unique symbol, call it with a dot, and delete it again.

### Flatten

```javascript
function flat(list, depth = 1) {
  const out = [];
  for (const item of list) {
    if (Array.isArray(item) && depth > 0) out.push(...flat(item, depth - 1));
    else out.push(item);
  }
  return out;
}
function flatWithoutRecursion(list) {
  const stack = [...list];
  const out = [];
  while (stack.length > 0) {
    const item = stack.pop();
    if (Array.isArray(item)) stack.push(...item);
    else out.push(item);
  }
  return out.reverse();
}
console.log(flat([1, [2, [3, [4]]]]), flat([1, [2, [3]]], Infinity));
console.log(flatWithoutRecursion([1, [2, [3, [4]]], 5]));
```

Output:
```text
[ 1, 2, [ 3, [ 4 ] ] ] [ 1, 2, 3 ]
[ 1, 2, 3, 4, 5 ]
```

"Now without recursion" is a usual second question. A stack of your own replaces the call stack. Taking from the end is fast, so the result comes out backwards and is turned around once.

### An event emitter

This one shows how you design a small class.

```javascript
class Emitter {
  #handlers = new Map();
  on(name, handler) {
    if (!this.#handlers.has(name)) this.#handlers.set(name, new Set());
    this.#handlers.get(name).add(handler);
    return () => this.off(name, handler);
  }
  off(name, handler) {
    this.#handlers.get(name)?.delete(handler);
  }
  once(name, handler) {
    const stop = this.on(name, (...args) => {
      stop();
      handler(...args);
    });
    return stop;
  }
  emit(name, ...args) {
    const handlers = this.#handlers.get(name) ?? [];
    for (const handler of [...handlers]) handler(...args);
    return handlers.size > 0;
  }
}
const bus = new Emitter();
const stop = bus.on("save", (id) => console.log("always", id));
bus.once("save", (id) => console.log("once", id));
bus.emit("save", 1);
bus.emit("save", 2);
stop();
console.log(bus.emit("save", 3), bus.emit("nothing"));
```

Output:
```text
always 1
once 1
always 2
false false
```

Talk about the choices. A `Set` makes removal fast, but the same handler can be added only once. The copy `[...handlers]` allows a handler to remove itself during the loop. What should happen if one handler throws? Here the others do not run. You could catch errors, collect them and throw at the end.

### Data tasks

The other typical tasks work on data: group, count, find duplicates, combine two lists, check brackets. Most become easy with one question: "what do I need to look up quickly?" The answer is the key of a `Map`. For brackets, the last one opened must be closed first, so use a stack.

```javascript
function isBalanced(text) {
  const pairs = { ")": "(", "]": "[", "}": "{" };
  const open = [];
  for (const char of text) {
    if ("([{".includes(char)) open.push(char);
    else if (char in pairs && open.pop() !== pairs[char]) return false;
  }
  return open.length === 0;
}
console.log(isBalanced("a(b[c]{d})"), isBalanced("(]"), isBalanced("(("));
```

Output:
```text
true false false
```

### Time and memory

Always finish with the cost. One loop over n items is O(n). A loop in a loop is O(n²). Sorting is O(n log n). Look out for hidden loops: `includes`, `indexOf`, spread and `slice` all walk through the array. So `result = [...result, item]` inside a loop is O(n²), while `push` keeps it at O(n).

### Exercise

Write `get(object, path, fallback)`, where the path is a text such as `"user.tags[1].name"`. It returns the value, or the fallback when something on the way is missing.

### Solution

```javascript
function get(object, path, fallback) {
  const keys = path.match(/[^.[\]]+/g) ?? [];
  let current = object;
  for (const key of keys) {
    if (current === null || current === undefined) return fallback;
    current = current[key];
  }
  return current === undefined ? fallback : current;
}
const data = { user: { tags: [{ name: "a" }, { name: null }] } };
console.log(get(data, "user.tags[0].name", "?"));
console.log(get(data, "user.tags[1].name", "?"));
console.log(get(data, "user.tags[7].name", "?"), get(data, "user.age", 0));
```

Output:
```text
a
null
? 0
```

The pattern takes every run of characters that is no dot and no bracket, so both ways of writing a step give a key. `null` is a real value and is returned, and only `undefined` gives the fallback. Ask the interviewer whether that is what they want.

### Key points

- Ask, give an example, write the simple version, test it, then improve it, and talk all the time.
- For `reduce`, a missing starting value is a different case from `undefined`.
- For `bind`, remember the order of arguments and the call with `new`.
- A `Map` answers "have I seen this", and a stack answers "which one was opened last".
- Finish with time and memory, and name the hidden loops.

### Questions

Question: Write your own bind. What must it handle?
Answer: It returns a function that calls the original with a fixed this and with the early arguments before the later ones. A complete version also handles new: then it creates an instance of the original function and ignores the fixed this.

Question: Why copy the handler list in an event emitter before calling the handlers?
Answer: A handler may remove itself or others, or add new ones, while the loop runs. With a copy, each emit calls exactly the handlers that were registered at its start. Without it, entries may be skipped or newly added ones called in the same round.

Question: What is the time complexity of building an array with result = [...result, item] in a loop?
Answer: Each turn copies all earlier items, so the total work is O(n squared). Using push on a local array is O(n), and it is safe because nobody outside sees the array while it is built.

Question: How do you turn a recursive solution into a loop?
Answer: Keep your own stack in an array. Put the start value on it, and while it is not empty, take one item, handle it and push what is still to be done. This avoids the limit of the call stack for deep data.

## Scenario questions with full answers
Experienced interviewers ask less about definitions and more about situations. "The page is slow." "Users see old data." They want to see how you find the cause, which options you know, and how you choose. This lesson gives you a frame and six complete answers. Read each question, answer it aloud, and only then read on.

### A frame for open questions

1. **Clarify.** Who sees it, since when, how often, on which devices?
2. **Measure or reproduce** before you change anything.
3. **List the likely causes**, the most probable first.
4. **Propose the simplest repair**, and name its price.
5. **Prevent** it: a test, a check, a measurement.

### Scenario 1: the search box shows wrong results

The situation: a user types "tea" quickly, and sometimes the list shows the results for "te".

Each key press starts a request, and the answers can arrive in another order than the questions. The answer for "te" came last and replaced the right one. This is a race. I would reproduce it with a slowed network. The repair has two parts. A debounce of about 300 milliseconds reduces the number of requests, but it does not remove the race. For that I abort the previous request with an `AbortController` before each new one, and ignore the `AbortError`. If the request cannot be aborted, I give each one a number and only draw the answer with the newest number. As a test, I use a fake search whose first answer is slower than its second.

### Scenario 2: the page gets slower during the day

The situation: support staff keep the page open for eight hours. In the afternoon it is slow, and a reload helps.

A reload helps, so something builds up in the page. I suspect a memory leak or a growing number of listeners or DOM elements. In the performance monitor of the browser tools I watch the heap size, listeners and nodes while I open and close the same ticket ten times. Then I compare two heap snapshots and look at the retainers of the objects that grew. Usual causes are listeners on `window`, intervals that are never cleared, and a cache without a limit. The repair is to give every view a cleanup, for example one abort signal for all its listeners. To prevent it, I would add an automated test that opens and closes the view many times and checks the count.

### Scenario 3: a double order

The situation: a few customers were charged twice.

First I find out how it happened: two clicks, a retry after a lost answer, or a page loaded again. Disabling the button while the request runs stops double clicks, but it cannot solve the case where the server did the work and the answer was lost. So the real protection must be on the server. The page creates a unique key when the checkout starts and sends it with every attempt. The server stores the key with the result, and for a repeated key it returns the first result and does not charge again. In the page I would also not retry payments automatically without such a key, and I would show a clear state such as "checking your payment".

### Scenario 4: a table with 100,000 rows

The situation: a report freezes the browser for ten seconds.

I measure which part takes the time: loading, calculating or drawing. Usually it is drawing, since 100,000 rows with ten cells are a million elements. Nobody reads them all, so I ask what users do with the table. Pages with filtering and sorting on the server are the simplest answer. If they need one long list, I use virtual scrolling and draw only the visible rows. If the calculation is slow, I look for a loop inside a loop first, and then move the work to a worker. For the time until data arrives, I show the header and a loading state at once.

### Scenario 5: an error only in production

The situation: `Cannot read properties of undefined (reading 'name')` appears in the logs, and you cannot repeat it.

I use the source map to find the original line and look at what the affected users have in common: browser, account, language, version. The message says that the object before `.name` was missing. So I ask which answers of the server can lack it, for example a user without a company. I test with such data. A `?.` at that line would hide the symptom. First I decide what a missing company means, show something sensible, and check the shape of the data where it enters the program. Then I add a test with this data. If the error started with a release, I compare the changes and roll back if many users are affected.

### Scenario 6: choosing where to keep the sign-in

The question: where do you store a session in a web application, and why?

I prefer a cookie that the server sets with `HttpOnly`, `Secure` and `SameSite=Lax`. A script cannot read it, so a cross-site scripting hole cannot copy it. Because the browser sends cookies by itself, I need protection against forged requests: `SameSite` and, for important actions, a token. A token in `localStorage` is simple, and it is not sent by itself, but any script on the page can read it, and it stays there. Keeping it only in memory is safer, but it is lost on reload, so you need a way to get a new one. Whatever I choose, sessions must end after a time, and the server must be able to end them.

### Questions about you and your work

Prepare two stories from your own projects: a hard bug and a decision with two good options. Say what the situation was, what **you** did, and what came out of it, in about two minutes. Honest details are more convincing than big words. If you do not know something, say so and say how you would find out.

Ask questions too: How do you test? How does code get to users? What would I work on in the first month?

### The last days before the interview

- Explain these aloud, two minutes each: closures, `this`, prototypes, the event loop, promises, and how a page is drawn.
- Write from memory: debounce, `Promise.all`, a deep clone, an event emitter.
- Build the project of the last chapter again without looking.
- Reread the key points of each lesson the evening before, and then sleep.

### Exercise

Answer this in the same frame: "After our last release, the first page takes four seconds longer on phones, and nothing looks different on my laptop."

### Solution

A good answer goes like this. I ask whether all phones are affected and whether the numbers come from real users. Then I load the old and the new version with a slowed processor and network and compare them, because a laptop hides the cost of JavaScript. My first suspect is the size of the bundle, so I compare the size reports of the two builds. A new library in the first bundle would fit. Other suspects are a large image, a script that stops the reading of the HTML, or requests that now run one after the other. If it is a library that only one dialog needs, I load it with `import()` when the dialog opens, or replace it with a smaller one. To prevent a repeat, I add a limit for the bundle size to the automatic checks and keep watching the loading time of real users.

The answer first compares and measures, names several causes in order, and ends with prevention.

### Key points

- Clarify, measure, list causes, repair simply, prevent.
- Say the price of each option. There is rarely only one right answer.
- A client can reduce double sends, but only the server can guarantee one effect.
- Do not hide a missing value with `?.` before you know what its absence means.
- Prepare two honest stories about your own work.

### Questions

Question: Answers to a search arrive in the wrong order. Is debounce enough to fix it?
Answer: No. Debounce lowers the number of requests, but two can still be on the way at the same time. Abort the previous request, or compare a request number and ignore old answers.

Question: How do you make sure that a payment is not executed twice?
Answer: The client creates a unique key for the checkout and sends it with each attempt. The server stores the key with the result and returns that result for a repeat. Disabling the button only helps against double clicks.

Question: A page is slow only after hours of use. Where do you look?
Answer: For something that grows: heap size, listeners, DOM nodes, timers and caches. I repeat one action many times, compare heap snapshots, and follow the retainers of the objects that increased. A reload that helps is a strong sign of a leak.

Question: An error appears only for some users in production. What are your first steps?
Answer: Use the source map to find the line, group the errors by browser, version and account, and look for what they share. Then rebuild the case with the same data. Repair the cause where the data enters, and add a test for it.

Question: Explain the event loop in one minute.
Answer: JavaScript runs one task at a time on one thread. The host does the waiting for timers and the network and puts callbacks in a queue. When the current task ends, all microtasks run, which are promise callbacks. Then the browser may draw, and the next task starts. So promises run before timers, and a long task blocks everything.
