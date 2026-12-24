---
title: Functions and scope
level: basic
---

## Writing functions and passing arguments
A **function** is a piece of code with a name that you can run many times with different values. It saves you from writing the same steps twice, and its name tells the reader what the steps are for. The names in its parentheses are **parameters**. The values you pass in a call are **arguments**.

JavaScript has three common ways to write one:

```javascript
function area(width, height) {
  return width * height;
}

const perimeter = function (width, height) {
  return 2 * (width + height);
};

const half = (value) => value / 2;

console.log(area(3, 4), perimeter(3, 4), half(9));
```

Output:
```text
12 14 4.5
```

The first is a **function declaration**. You may call it above the place where it is written. The second is a **function expression**: a function used as a value and stored in a variable. The third is an **arrow function**, a short form of the second.

### Arrow functions

If the body is one expression, you can leave out the braces and the word `return`. With braces, you must write `return` yourself. To return an object in the short form, put parentheses around it, because a bare brace starts a body.

```javascript
const double = (n) => n * 2;
const broken = (n) => { n * 2; };
const makeUser = (name) => ({ name, active: true });
console.log(double(4), broken(4));
console.log(makeUser("Mina"));
```

Output:
```text
8 undefined
{ name: 'Mina', active: true }
```

`broken` calculates a value and drops it. Arrow functions also have no `this`, no `arguments` and cannot be used with `new`. That makes them right for short callbacks. The lesson on `this` explains why it matters.

### What return does

`return` ends the function and hands one value back to the place of the call. A function without `return` gives `undefined`. To hand back several values, return an object or an array and take it apart at the call.

```javascript
function minMax(numbers) {
  return { min: Math.min(...numbers), max: Math.max(...numbers) };
}
const { min, max } = minMax([4, 9, 2]);
console.log(min, max);
```

Output:
```text
2 9
```

### Defaults, rest and spread

JavaScript does not check the number of arguments. A missing one is `undefined`, and an extra one is ignored. A **default value** is used when the argument is missing or `undefined`. It is not used for `null`.

Three dots have two opposite jobs. In a parameter list they are **rest**: they collect the remaining arguments in an array. In a call they are **spread**: they pass the items of an array as single arguments.

```javascript
function greet(name = "guest", greeting = "Hello") {
  return `${greeting}, ${name}`;
}
console.log(greet(), "|", greet("Omar", undefined), "|", greet(null));

function sum(label, ...amounts) {
  let total = 0;
  for (const amount of amounts) total += amount;
  return `${label}: ${total}`;
}
const prices = [5, 10, 20];
console.log(sum("Total", ...prices, 1));
```

Output:
```text
Hello, guest | Hello, Omar | Hello, null
Total: 36
```

Defaults are worked out at the time of each call, from left to right, so a default can use an earlier parameter, and `items = []` gives a new array every time.

Older code uses `arguments`, an object that holds all arguments. It looks like an array but has no array methods. Use a rest parameter instead.

### Options as one object

A call such as `createUser("Mina", true, false, 30)` says nothing to the reader. When there are more than two or three parameters, take one object and unpack it in the parameter list. The order then does not matter, and each value has a name.

```javascript
function createUser({ name, admin = false, age } = {}) {
  return `${name} admin=${admin} age=${age ?? "unknown"}`;
}
console.log(createUser({ name: "Mina", age: 30 }));
console.log(createUser());
```

Output:
```text
Mina admin=false age=30
undefined admin=false age=unknown
```

The `= {}` at the end lets the caller pass nothing. Without it, unpacking `undefined` throws a `TypeError`.

### How arguments are passed

A parameter is a new variable that receives a copy of the value. For an object, the value that is copied is the reference, which is the address of the object. So a function can change the object that its caller passed, but assigning the parameter to something else changes nothing outside.

```javascript
function rename(user) {
  user.name = "changed";
  user = { name: "new object" };
}
const person = { name: "Mina" };
rename(person);
console.log(person.name);
```

Output:
```text
changed
```

> Avoid changing the objects you receive. Return a new object instead, so that the caller decides what to keep.

### Exercise

Write `average(...numbers)` that returns the average, and 0 when it is called with nothing.

### Solution

```javascript
function average(...numbers) {
  if (numbers.length === 0) return 0;
  let total = 0;
  for (const number of numbers) total += number;
  return total / numbers.length;
}
console.log(average(4, 6, 11), average());
```

Output:
```text
7 0
```

Without the guard, an empty call would divide 0 by 0 and return `NaN`.

### Key points

- An arrow function with braces needs its own `return`. Wrap a returned object in parentheses.
- Default values are used for `undefined`, not for `null`, and are worked out at each call.
- Rest collects arguments into an array, and spread passes an array as arguments.
- Arguments are copied, but for objects the copy is a reference, so changes inside the object are visible outside.

### Questions

Question: What is the difference between a function declaration and a function expression?
Answer: A declaration is available in its whole scope, so you can call it above its line. A function expression is a value stored in a variable, so it exists only after that line has run. Calling it earlier throws an error with const or let.

Question: How do arrow functions differ from normal functions?
Answer: They have no this, arguments or prototype of their own and take this from the code around them. They cannot be called with new. They also have a short form that returns an expression directly.

Question: Is JavaScript pass by value or pass by reference?
Answer: It always passes by value, but the value of an object variable is a reference. So a function can change the properties of the caller's object, but assigning a new object to the parameter does not affect the caller.

Question: What does greet(null) use when the parameter has a default value?
Answer: It uses null. A default value replaces only undefined, including a missing argument. If null should also get the default, use ?? inside the function.

## Scope, hoisting and the temporal dead zone
The **scope** of a variable is the part of the program where its name can be used. JavaScript decides this from the place where the code is written, not from where a function is called. This rule is called **lexical scope**. If you know it, you can answer most of the "what does this print" questions about variables.

### The kinds of scope

- **Block scope**: `let`, `const` and `class` live in the nearest braces.
- **Function scope**: parameters and `var` live in the whole function.
- **Module scope**: a name at the top of a module is visible only in that file, unless you export it.
- **Global scope**: names that exist everywhere, such as `console`. In an old script (not a module), a `var` or a function at the top becomes a property of the global object, and two scripts can overwrite each other.

When code uses a name, the engine looks in the current scope, then in the scope around it, and so on to the global scope. This path is the **scope chain**. If nothing is found, you get a `ReferenceError`.

```javascript
const place = "module";
function outer() {
  const place = "outer";
  function inner() {
    console.log(place);
  }
  return inner;
}
function caller() {
  const place = "caller";
  outer()();
  return place;
}
console.log(caller());
```

Output:
```text
outer
caller
```

`inner` runs inside `caller`, but it was written inside `outer`, so it sees the `place` of `outer`. The inner name hides the outer one with the same name. This is called **shadowing**. It is legal, but it can confuse a reader.

### Hoisting

Before a scope runs, the engine reads it and registers all the names declared in it. The effect looks as if declarations move to the top, and it is called **hoisting**. What a name holds before its line depends on how it was declared.

| Declaration | Before its line |
|---|---|
| `function name() {}` | the complete function, ready to call |
| `var` | `undefined` |
| `let`, `const`, `class` | registered, but reading it throws |
| `const f = () => {}` | the same as `const`: reading it throws |

```javascript
console.log(add(2, 3));
console.log(count);
var count = 5;
function add(a, b) {
  return a + b;
}
try {
  console.log(limit);
} catch (error) {
  console.log(error.message);
}
let limit = 10;
```

Output:
```text
5
undefined
Cannot access 'limit' before initialization
```

Only the declaration of `count` is registered early. The assignment of 5 stays on its line, so the first print shows `undefined`.

### The temporal dead zone

From the start of the block until the line that declares it, a `let` or `const` name exists but cannot be used. This time is called the **temporal dead zone**. It proves that these names are hoisted too: the inner name already hides the outer one.

```javascript
const rate = 1;
function convert(amount) {
  try {
    return amount * rate;
    const rate = 2;
  } catch (error) {
    return error.name;
  }
}
console.log(convert(10));
```

Output:
```text
ReferenceError
```

You could expect 10, from the outer `rate`. But the inner `rate` belongs to the whole block, and the line that would fill it has not run. The dead zone is about time, not position: a function may mention a `let` variable that is declared further down, as long as the call happens after that line.

### Why var causes trouble

`var` ignores blocks, so a loop has one shared variable, and it stays alive after the loop.

```javascript
for (var i = 0; i < 2; i++) {
  var message = `turn ${i}`;
}
console.log(i, message);

function check(open) {
  if (open) {
    var label = "open";
  }
  return label;
}
console.log(check(true), check(false));
```

Output:
```text
2 turn 1
open undefined
```

`check(false)` does not throw, because `label` belongs to the whole function. With `let` you would see the mistake at once.

### Global variables

Try to have none. Any code can change a global, so you cannot know its value by reading one file. Modules solve most of this. If you must reach the global object, `globalThis` is its name in every host. In a browser it is the same as `window`.

### An old trick you will still see

Before modules, people wrapped code in a function and called it right away to get a private scope. This is an **immediately invoked function expression**, or IIFE:

```javascript
const counter = (function () {
  let count = 0;
  return { next: () => ++count };
})();
console.log(counter.next(), counter.next());
```

Output:
```text
1 2
```

The parentheses around the function make it an expression, and the last pair calls it. In new code, a module or a plain block with `let` and `const` does the same job.

### Exercise

What does this program print, and why?

```javascript
var x = 1;
function show() {
  console.log(x);
  var x = 2;
  console.log(x);
}
show();
```

### Solution

It prints `undefined` and then `2`. The `var x` inside `show` is hoisted to the top of `show`, so it hides the outer `x` in the whole function. At the first print it has no value yet. With `let` in place of the inner `var`, the first print would throw a `ReferenceError`.

### Key points

- Scope depends on where the code is written, not on where the function is called.
- Function declarations are ready before their line. `var` is `undefined` before it, and `let`, `const` and `class` throw.
- The temporal dead zone runs from the start of the block to the declaration.
- An inner name hides an outer one in its whole scope, even above its own line.

### Questions

Question: What is hoisting?
Answer: Before a scope runs, the engine registers every name declared in it. A function declaration is usable at once, a var starts as undefined, and let, const and class cannot be read until their line runs. The assignments themselves are not moved.

Question: Are let and const hoisted?
Answer: Yes, their names are registered at the start of the block, but they stay uninitialized. Reading one before its declaration throws a ReferenceError. You can see that they are hoisted because an inner let hides an outer variable even above its own line.

Question: What does lexical scope mean?
Answer: The variables that a function can use are decided by the place where the function is written. It keeps that access wherever it is called from. The caller's local variables are never visible to it.

Question: Why does a var declared in an if block exist after the block?
Answer: var belongs to the nearest function, not the nearest block. The name is registered for the whole function, so it can be read after the block, and it holds undefined if the block did not run.

## Functions as values and callbacks
In JavaScript a function is a value, like a number or an object. You can store it in a variable, put it in an array, pass it to another function and return it. People say that functions are **first class**. Almost every library you will use depends on this idea.

### Passing a function

A function that you pass to another function is a **callback**: the other function calls it back at the right moment. A function that takes or returns a function is a **higher-order function**.

```javascript
function repeat(times, action) {
  for (let i = 0; i < times; i++) {
    action(i);
  }
}
repeat(2, (i) => console.log("line", i));

const formats = {
  upper: (text) => text.toUpperCase(),
  quoted: (text) => `"${text}"`,
};
for (const [name, format] of Object.entries(formats)) {
  console.log(name, format("tea"));
}
```

Output:
```text
line 0
line 1
upper TEA
quoted "tea"
```

`repeat` knows how to loop, and the caller decides what happens each time. The two concerns are now separate, and `repeat` can be used for anything.

### Pass the function, do not call it

The most common mistake with callbacks is a pair of extra parentheses. `save` is the function. `save()` runs it now and gives its result.

```javascript
const log = [];
const save = () => {
  log.push("saved");
  return "done";
};
const later = [save];
console.log(log.length);
console.log(later[0](), log.length);
```

Output:
```text
0
done 1
```

So write `button.addEventListener("click", save)` and not `save()`. If you need to pass arguments, wrap the call: `() => save(order)`.

### Know which arguments you receive

The function that calls your callback decides which arguments it gets. An array's `map`, which calls a function for each item, passes three: the item, its position and the whole array. If you hand it a function that accepts more than one parameter, the extra values can do harm.

```javascript
console.log(["10", "10", "10"].map(parseInt));
console.log(["10", "10", "10"].map((text) => parseInt(text, 10)));
```

Output:
```text
[ 10, NaN, 2 ]
[ 10, 10, 10 ]
```

`parseInt` takes a text and a number base. `map` gives it the position as the base. Base 0 means "decide yourself", base 1 does not exist, and in base 2 the text `"10"` is 2. A small arrow function passes only what you mean.

### Returning a function

A function can build another function and fix some values in it. This is useful for making a family of similar functions.

```javascript
const hasRole = (role) => (user) => user.roles.includes(role);
const isAdmin = hasRole("admin");
const users = [
  { name: "Mina", roles: ["admin", "editor"] },
  { name: "Omar", roles: ["viewer"] },
];
console.log(users.filter(isAdmin).map((user) => user.name));
```

Output:
```text
[ 'Mina' ]
```

`hasRole("admin")` returns a new function that remembers the role. That memory is called a **closure**, and it has its own lesson. `filter` keeps the items for which the function returns a truthy value.

### Synchronous and asynchronous callbacks

Some callbacks run before the outer function returns, as in `map` and `filter`. These are synchronous. Others are stored and run later, for example after a timer or a click. These are asynchronous. The syntax is the same, so you must know which kind you have.

```javascript
setTimeout(() => console.log("from the timer"), 0);
[1].forEach(() => console.log("from forEach"));
console.log("last line");
```

Output:
```text
from forEach
last line
from the timer
```

The timer waits until the current code has finished, even with a delay of 0. The chapter on asynchronous code explains the reason.

### Pure functions

A function is **pure** if its result depends only on its arguments and it changes nothing outside itself. Pure functions are easy to test and safe to reuse. Reading the clock, printing, or changing a global are **side effects**. A program needs side effects, but it helps to keep them in a few places and to make the rest pure.

### Recursion

A function may call itself. This is **recursion**, and it suits data that contains smaller copies of itself, such as folders in folders. It needs a case that stops.

```javascript
function countFiles(folder) {
  let count = folder.files.length;
  for (const child of folder.folders) count += countFiles(child);
  return count;
}
const root = {
  files: ["a", "b"],
  folders: [{ files: ["c"], folders: [] }, { files: [], folders: [] }],
};
console.log(countFiles(root));
```

Output:
```text
3
```

Each call waits for the calls inside it. These waiting calls are kept on the **call stack**, which has a limited size. Without a stop, or with extreme depth, you get `RangeError: Maximum call stack size exceeded`.

### Exercise

Write `applyAll(value, ...steps)`. It passes the value through each function in turn. `applyAll("  Tea ", (t) => t.trim(), (t) => t.toLowerCase())` returns `"tea"`.

### Solution

```javascript
function applyAll(value, ...steps) {
  let result = value;
  for (const step of steps) {
    result = step(result);
  }
  return result;
}
console.log(applyAll("  Tea ", (t) => t.trim(), (t) => t.toLowerCase()));
console.log(applyAll(5));
```

Output:
```text
tea
5
```

The rest parameter collects the functions in an array. With no steps, the loop does nothing and the value comes back unchanged.

### Key points

- A function is a value. Pass `save`, not `save()`.
- The caller of a callback decides its arguments, so wrap functions such as `parseInt` in an arrow function.
- Array methods call their callback at once. Timers and events call it later.
- A pure function depends only on its arguments and changes nothing outside.
- Recursion needs a stopping case, and very deep recursion overflows the call stack.

### Questions

Question: What does it mean that functions are first class in JavaScript?
Answer: A function is an ordinary value. It can be stored in a variable, kept in an object or array, passed as an argument and returned from another function. This makes callbacks and higher-order functions possible.

Question: What does ["10", "10", "10"].map(parseInt) return, and why?
Answer: It returns 10, NaN and 2. map passes the item and its position, and parseInt reads the position as the number base. Base 0 falls back to 10, base 1 is invalid, and "10" in base 2 is 2.

Question: A click handler runs as soon as the page loads and never on a click. What is wrong?
Answer: The code calls the function while registering it, as in addEventListener("click", save()). That passes the result of save instead of save itself. Pass the function without parentheses, or wrap it in an arrow function if it needs arguments.

Question: What causes Maximum call stack size exceeded?
Answer: Too many calls are waiting at the same time, usually because a recursive function has no stopping case or never reaches it. It can also happen with correct recursion on very deep data. The fix is a proper stopping case, or a loop with your own stack.
