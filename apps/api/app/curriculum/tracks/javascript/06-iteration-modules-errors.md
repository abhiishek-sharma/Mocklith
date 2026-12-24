---
title: Iterators, modules, errors and data formats
level: intermediate
---

## Iterators and generators
`for...of` works on arrays, strings, maps and sets. It can also work on your own objects. The language defines a small agreement, the **iteration protocol**, and any object that follows it can be looped over, spread, destructured and passed to `Array.from`.

The agreement has two parts.

- An **iterable** has a method under the key `Symbol.iterator`. The method returns an iterator.
- An **iterator** has a method `next()`. Each call returns an object `{ value, done }`. When `done` is true, there are no more values.

```javascript
const iterator = ["tea", "milk"][Symbol.iterator]();
console.log(iterator.next());
console.log(iterator.next());
console.log(iterator.next());
```

Output:
```text
{ value: 'tea', done: false }
{ value: 'milk', done: false }
{ value: undefined, done: true }
```

This is what `for...of` does for you. It asks for the iterator, calls `next` until `done` is true, and gives you each `value`.

### Making your own iterable

```javascript
class Range {
  constructor(from, to) {
    this.from = from;
    this.to = to;
  }
  [Symbol.iterator]() {
    let current = this.from;
    const last = this.to;
    return {
      next: () =>
        current <= last
          ? { value: current++, done: false }
          : { value: undefined, done: true },
    };
  }
}
const range = new Range(1, 4);
console.log([...range], Math.max(...range));
const [first, second] = range;
console.log(first, second);
```

Output:
```text
[ 1, 2, 3, 4 ] 4
1 2
```

The position is kept in `current`, inside the closure of one iterator. So each loop starts from the beginning, and two loops at the same time do not disturb each other.

### Generators

Writing `next` by hand is slow work. A **generator function** does it for you. You mark it with a star, and `yield` hands out one value and pauses the function. The next call of `next` continues right after that `yield`, with all local variables still there.

```javascript
function* range(from, to) {
  console.log("start");
  for (let n = from; n <= to; n++) {
    yield n;
  }
  console.log("end");
}
const numbers = range(1, 2);
console.log("nothing has run yet");
for (const n of numbers) console.log(n);
console.log([...numbers]);
```

Output:
```text
nothing has run yet
start
1
2
end
[]
```

Calling the function runs none of its code. It only returns a generator object, which is both an iterator and an iterable. The last line shows that a generator can be used once. After the end, it stays empty. Call the function again for a new one.

### Lazy sequences

Values are produced only when somebody asks. This is called **lazy evaluation**. It means that a generator can be endless, or can read a huge input piece by piece without holding all of it in memory.

```javascript
function* ids(prefix) {
  let n = 1;
  while (true) yield `${prefix}-${n++}`;
}
function* take(count, source) {
  if (count <= 0) return;
  for (const value of source) {
    yield value;
    if (--count === 0) return;
  }
}
function* filter(source, test) {
  for (const value of source) if (test(value)) yield value;
}
const even = filter(ids("job"), (id) => Number(id.slice(4)) % 2 === 0);
console.log([...take(3, even)]);
```

Output:
```text
[ 'job-2', 'job-4', 'job-6' ]
```

Each function takes a source and gives a new sequence, like steps in a factory line. No step makes a full array. Current engines also have `map`, `filter`, `take` and `toArray` directly on iterators, so `ids("job").take(3).toArray()` works there.

### Leaving early and cleaning up

When a `for...of` loop ends with `break`, `return` or an error, it calls the iterator's `return` method. In a generator, this runs the `finally` block. So a generator can close what it opened.

```javascript
function* readLines(lines) {
  try {
    yield* lines;
  } finally {
    console.log("file closed");
  }
}
for (const line of readLines(["a", "b", "c"])) {
  if (line === "b") break;
  console.log(line);
}
```

Output:
```text
a
file closed
```

`yield*` hands out all the values of another iterable.

### Talking to a generator

`next(value)` can also send a value in. It becomes the result of the `yield` where the function paused. Before `async` functions existed, libraries used this to write asynchronous code. Today you rarely need it, but it explains the idea that a function can pause and continue.

> Plain objects are not iterable. `for (const x of { a: 1 })` throws `TypeError: ... is not iterable`. Loop over `Object.entries(object)` instead.

### Exercise

Write a generator `chunks(list, size)` that yields pieces of an array. `[...chunks([1, 2, 3, 4, 5], 2)]` gives `[[1, 2], [3, 4], [5]]`.

### Solution

```javascript
function* chunks(list, size) {
  for (let start = 0; start < list.length; start += size) {
    yield list.slice(start, start + size);
  }
}
console.log([...chunks([1, 2, 3, 4, 5], 2)]);
```

Output:
```text
[ [ 1, 2 ], [ 3, 4 ], [ 5 ] ]
```

`slice` stops at the end of the list by itself, so the short last piece needs no special case.

### Key points

- An iterable has `[Symbol.iterator]()`, which returns an iterator with `next()`.
- `next()` returns `{ value, done }`.
- A generator function pauses at each `yield` and runs only when a value is asked for.
- A generator object can be used once.
- Leaving a loop early runs the `finally` block of the generator.

### Questions

Question: What is the difference between an iterable and an iterator?
Answer: An iterable is an object you can loop over. Its Symbol.iterator method returns an iterator. The iterator does the walking: its next method returns the next value and whether the sequence is finished. A generator object is both.

Question: What happens when you call a generator function?
Answer: None of its body runs. You receive a generator object. The body runs up to the first yield when next is called, for example by a for...of loop, and continues from there on each further call.

Question: When is a generator better than returning an array?
Answer: When the sequence is very long or endless, when each value is expensive, or when the caller may stop early. Values are made one at a time, so memory stays small and no work is wasted. An array is better when you need the length, positions or several passes.

Question: Why does spreading a plain object into an array fail?
Answer: [...object] needs an iterable, and plain objects have no Symbol.iterator method, so it throws a TypeError. Use Object.values or Object.entries. Spread inside braces is a different feature that copies properties.

## Modules, packages and build tools
A program of more than a few hundred lines needs to be split into files. A **module** is a file with its own scope. Nothing in it is visible outside unless the file exports it, and other files get it by importing. This keeps names from clashing and makes it clear who uses what.

JavaScript has two module systems. **ES modules** are the standard, in browsers and in Node.js. **CommonJS** is the older system of Node.js, and you will still meet it.

### ES modules

```javascript
// money.js
export const TAX = 0.2;
export function withTax(amount) {
  return amount * (1 + TAX);
}
export default class Invoice {}

// main.js
import Invoice, { withTax, TAX as taxRate } from "./money.js";
import * as money from "./money.js";
console.log(withTax(100), taxRate, money.TAX);
```

A file can have many **named exports** and one **default export**. Named imports use braces and must match the name, or rename it with `as`. A default import has no braces, and you choose its name. Many teams prefer named exports, because the same name is used everywhere and editors can find it.

Things to know about ES modules:

- Imports are resolved before any code runs, so they work from the top of the file, and a wrong name is an error at the start.
- A module runs **once**, however many files import it. All of them share the same values. So a module is a simple way to share one object in a whole program.
- An import is a **live view** of the exported variable. If the module changes it, you see the new value. You cannot assign to it yourself.
- `await` may be used at the top level.
- Modules are always in strict mode, and in a page they are deferred.

```javascript
// counter.js
export let count = 0;
export const increase = () => {
  count += 1;
};

// main.js
import { count, increase } from "./counter.js";
increase();
console.log(count); // 1, because the import is a live view
```

### Loading a module later

`import("./chart.js")` with parentheses is a function-like form that returns a promise. The file is loaded when that line runs. Use it for large parts that only some users need.

```javascript
button.addEventListener("click", async () => {
  const { drawChart } = await import("./chart.js");
  drawChart(data);
});
```

### CommonJS

```javascript
// money.cjs
const TAX = 0.2;
module.exports = { TAX, withTax: (amount) => amount * (1 + TAX) };

// main.cjs
const { withTax } = require("./money.cjs");
```

| Point | ES modules | CommonJS |
|---|---|---|
| Syntax | `import`, `export` | `require`, `module.exports` |
| When it loads | before the code runs | when the line runs, one file at a time |
| What you get | a live view | the current value of `module.exports` |
| Browser | yes | only through a bundler |
| Top level `await` | yes | no |

Node.js decides by the file name and by the setting in `package.json`. `.mjs` is always an ES module and `.cjs` is always CommonJS. For `.js`, the line `"type": "module"` chooses ES modules.

### Circular imports

If file A imports B and B imports A, one of them runs first, before the other has filled its exports. With ES modules you may then get `Cannot access 'x' before initialization`. It works if the value is only used later, inside a function. The real cure is to move the shared part to a third file.

### Packages

A **package** is a folder of code that others can install. `package.json` lists the packages your project needs, and its lock file records the exact versions, so commit both. An import without `./`, such as `import express from "express"`, looks for a package in `node_modules`.

```bash
npm init -y
npm install express
npm install --save-dev vitest
npm ci
```

`npm ci` installs exactly what the lock file says and is right for servers that build your project. A version such as `^4.18.2` allows newer versions with the same first number. `~4.18.2` allows only newer fixes, with the same first two numbers.

### What build tools do

Browsers can load ES modules directly, but large projects use a **bundler**. It follows the imports from a starting file and writes a few optimized files. It also:

- removes exports that nobody uses, which is called **tree shaking**. This works because imports and exports can be read without running the code.
- splits the program at each `import()`, so that parts load when needed.
- makes the code smaller by shortening names (**minifying**) and writes **source maps**, so that errors still point at your original lines.

A **transpiler** rewrites new syntax into older syntax for old browsers. New syntax can be rewritten. A missing function, such as a new array method, needs a **polyfill** that adds it.

A **linter** reads the code and warns about likely mistakes. A formatter fixes the layout. A type checker finds wrong types before the program runs. Most teams run all three automatically.

### Exercise

`settings.js` exports `let theme = "light"` and a function `setTheme(value)`. `main.js` imports both, calls `setTheme("dark")`, prints `theme`, and then runs `theme = "blue"`. What happens at each step?

### Solution

The print shows `dark`, because the import is a live view of the variable in `settings.js`. The assignment throws `TypeError: Assignment to constant variable.`, because an imported name is read-only for the importing file. Only the module that owns the variable may change it, which is why it exports a function for that.

### Key points

- A module has its own scope and runs once, and everyone who imports it shares the same values.
- ES imports are resolved before the code runs, and they are live, read-only views.
- `import()` loads a module when needed and returns a promise.
- CommonJS uses `require` and `module.exports` and loads while the code runs.
- Commit the lock file, and use `npm ci` for repeatable installs.

### Questions

Question: Why can a build tool remove unused exports from ES modules more reliably than from CommonJS modules?
Answer: Imports and exports are fixed syntax that can be read without running the code, so the tool knows what is used. In CommonJS, require is a function call and exports are built at run time, so the tool often cannot be sure.

Question: Two files import the same module. Does its code run twice?
Answer: No. The module runs once, on first use, and the result is kept. Both files receive the same exported values, so a change of a shared object in one file is visible in the other.

Question: What is the difference between a transpiler and a polyfill?
Answer: A transpiler rewrites new syntax into older syntax before the program runs. A polyfill is code that runs in the browser and adds a missing function or object. Syntax cannot be added while running, and a missing method cannot be solved by syntax alone.

Question: What does the lock file do?
Answer: It records the exact version of every installed package, including the packages of your packages. With npm ci everyone gets the same set. Without it, a version range could bring a newer release that breaks the build.

## Errors: throw, try, catch and finally
Things go wrong: a file is missing, a user types a letter in a number field, the network fails. An **exception** is JavaScript's way of saying "I cannot continue here". `throw` stops the current function, and the error travels up through the functions that called it until somebody catches it. If nobody does, the program reports it, and in Node.js it ends.

```javascript
function parseAge(text) {
  const age = Number(text);
  if (!Number.isInteger(age) || age < 0) {
    throw new RangeError(`not a valid age: ${text}`);
  }
  return age;
}
try {
  console.log(parseAge("30"));
  console.log(parseAge("abc"));
  console.log("never printed");
} catch (error) {
  console.log(error.name, "|", error.message);
} finally {
  console.log("done");
}
```

Output:
```text
30
RangeError | not a valid age: abc
done
```

When a line in `try` throws, the rest of the block is skipped and `catch` runs. `finally` runs in every case, with an error or without, and even after a `return`. Use it to close things: hide a loading sign, release a lock, close a file.

### The Error object

Always throw an `Error` object and not a string. It carries a `name`, a `message` and a `stack`, which lists the calls that led to the place. A thrown string has none of these.

| Built in type | Usual cause |
|---|---|
| `TypeError` | a value of the wrong type, for example calling `undefined` |
| `ReferenceError` | a name that does not exist or is not ready |
| `RangeError` | a value outside the allowed range |
| `SyntaxError` | code or JSON that cannot be read |
| `AggregateError` | several errors in one, from `Promise.any` |

### Your own error classes

A caller often needs to tell errors apart. A missing user is a normal case with its own message, and a broken database is not. Do not compare message texts, because they change. Make a class.

```javascript
class NotFoundError extends Error {
  constructor(kind, id, options) {
    super(`${kind} ${id} was not found`, options);
    this.name = "NotFoundError";
    this.id = id;
  }
}
function loadUser(id) {
  throw new NotFoundError("user", id);
}
try {
  loadUser(7);
} catch (error) {
  if (!(error instanceof NotFoundError)) throw error;
  console.log(error.message, error.id, error instanceof Error);
}
```

Output:
```text
user 7 was not found 7 true
```

The line with `throw error` is important. `catch` receives every error, also a typing mistake in your own code. Handle the ones you know, and throw the others again.

### Keeping the first cause

When a low level error means nothing to the caller, wrap it in one that does, and keep the original as its `cause`.

```javascript
function readConfig(text) {
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error("the config file is not valid", { cause: error });
  }
}
try {
  readConfig("{ oops");
} catch (error) {
  console.log(error.message);
  console.log(error.cause.name);
}
```

Output:
```text
the config file is not valid
SyntaxError
```

Logs then show both: what the program was doing, and what really broke.

### What try cannot catch

A `try` block only covers code that runs **during** it. A timer callback runs later, after the block has ended, so its error escapes. The same is true for a promise that you do not `await`.

```javascript
try {
  setTimeout(() => {
    try {
      throw new Error("late");
    } catch (error) {
      console.log("caught inside the callback:", error.message);
    }
  }, 0);
  console.log("the outer try has ended");
} catch {
  console.log("never runs");
}
```

Output:
```text
the outer try has ended
caught inside the callback: late
```

### Throw or return?

Throw for things that should not happen, or that this function cannot solve. For an expected result, such as "no user with this name", returning `null` or `undefined` is often simpler. Whatever you choose, be consistent and write it down.

- Catch an error where you can do something useful: show a message, try again, use a default.
- Never write an empty `catch {}`. The program then fails in silence, and you will search for hours.
- Add one last handler for what you missed. In a page these are the events `error` and `unhandledrejection` on `window`, and in Node.js the events `uncaughtException` and `unhandledRejection` on `process`. Report the error there. In a server, end the process and let it start again, because its state may be damaged.

> Show users a plain sentence. Keep the message and the stack for your logs, because they can reveal how your system is built.

### Exercise

Write `parseJson(text, fallback)`. It returns the parsed value, or the fallback if the text is not valid JSON. Any other kind of error must not be hidden.

### Solution

```javascript
function parseJson(text, fallback) {
  try {
    return JSON.parse(text);
  } catch (error) {
    if (error instanceof SyntaxError) return fallback;
    throw error;
  }
}
console.log(parseJson('{"a":1}', {}), parseJson("oops", {}));
```

Output:
```text
{ a: 1 } {}
```

`JSON.parse` throws a `SyntaxError` for bad text. Everything else goes on to the caller.

### Key points

- `throw` stops the function, and the error moves up until a `catch` takes it.
- `finally` always runs, so it is the place for cleaning up.
- Throw `Error` objects, make classes for errors that callers must tell apart, and rethrow the ones you do not know.
- `{ cause: error }` keeps the original error when you wrap it.
- `try` does not catch errors from callbacks that run later or from promises you do not await.

### Questions

Question: Why should you throw an Error object and not a string?
Answer: An Error records the stack, which shows where it was thrown, and has a name and a message. Tools and handlers rely on these. A string carries only its text, and instanceof checks do not work on it.

Question: A try block around setTimeout does not catch the error in the callback. Why?
Answer: The callback runs later, when the try block has already ended and its function has returned. The error starts from the event loop, not from your block. Put the try inside the callback, or wrap the timer in a promise and await it.

Question: When does finally run, and what is it for?
Answer: It runs after try and catch in every case, also when they return or throw. It is for cleanup such as closing a connection or hiding a loading sign. Avoid returning from it, because that replaces the result or hides the error.

Question: Your catch block logs the error and continues, and later the program fails with strange data. What should change?
Answer: The block hides errors that it cannot solve. Handle only the errors you expect, for example with an instanceof check, and throw the rest again. Code after a failure should not run with missing data.

## JSON, dates and Intl formatting
Programs exchange data as text and show it to people. Three tools of the language do this work: `JSON` for exchange, `Date` for points in time, and `Intl` for showing numbers and dates in the reader's own way.

### JSON

**JSON** is a text format for data. It looks like a JavaScript object, but it is stricter: keys need double quotes, and there are no comments, functions or trailing commas. `JSON.stringify` makes text from a value, and `JSON.parse` makes a value from text.

```javascript
const order = {
  id: 1,
  made: new Date(Date.UTC(2026, 0, 5)),
  note: undefined,
  sizes: new Set([1]),
  total: NaN,
};
const text = JSON.stringify(order);
console.log(text);
const back = JSON.parse(text);
console.log(typeof back.made);
console.log(JSON.stringify([undefined, () => 1]));
```

Output:
```text
{"id":1,"made":"2026-01-05T00:00:00.000Z","sizes":{},"total":null}
string
[null,null]
```

Several things were lost without a warning. The date became a string, `undefined` disappeared, the set became empty and `NaN` became `null`. A BigInt or an object that refers to itself makes `stringify` throw.

You can control both directions. The second argument of `stringify` is a list of keys or a function, and the third adds spaces for reading. An object with a `toJSON` method decides its own form. `parse` takes a function, the **reviver**, that sees every key and value.

```javascript
const user = { name: "Mina", password: "x", joined: "2026-01-05" };
console.log(JSON.stringify(user, ["name", "joined"], 2));
const parsed = JSON.parse(JSON.stringify(user), (key, value) =>
  key === "joined" ? new Date(value) : value,
);
console.log(parsed.joined.getUTCFullYear());
```

Output:
```text
{
  "name": "Mina",
  "joined": "2026-01-05"
}
2026
```

> Text from outside may be broken or have another shape than you expect. Put `JSON.parse` in a `try`, and check the fields you need before you use them.

### Dates

A `Date` holds one number: the milliseconds since the start of 1970 in **UTC**, the world's reference time. It has no time zone of its own. The zone only matters when you read parts of it or show it.

```javascript
const start = new Date("2026-03-01T10:00:00Z");
const end = new Date(start);
end.setUTCDate(end.getUTCDate() + 45);
console.log(end.toISOString());
console.log((end - start) / (24 * 60 * 60 * 1000), "days");
console.log(new Date(Date.UTC(2026, 0, 31)).getUTCMonth());
console.log(Number.isNaN(new Date("tomorrow").getTime()));
```

Output:
```text
2026-04-15T10:00:00.000Z
45 days
0
true
```

Four traps wait here:

- **Months start at 0.** January is 0 and December is 11, while days start at 1.
- `new Date("2026-03-01")`, a date alone, is read as UTC. `new Date("2026-03-01T00:00")`, with a time and no zone, is read as local time. Always write the zone.
- `getDate()` uses the zone of the computer, and `getUTCDate()` uses UTC. Mixing them moves a date by one day for some users.
- A `Date` can be changed. Copy it with `new Date(old)` before you use a `set` method.

An invalid text does not throw. It gives an invalid date whose time is `NaN`.

Adding days through the calendar methods is right, because some local days have 23 or 25 hours when clocks change. Store and send times as ISO text in UTC, and change them to local time only when you show them. A birthday is not a point in time, so store it as plain text such as `"1995-06-14"`.

A newer standard, `Temporal`, has separate types for a date, a time and a time zone and avoids these traps. Check that your browsers support it before you rely on it.

### Intl

Do not build date and number formats by hand. Countries differ in the order of day and month, in the decimal sign and in the place of the currency. `Intl` knows these rules.

```javascript
const price = 1234567.5;
const euro = (locale) =>
  new Intl.NumberFormat(locale, { style: "currency", currency: "EUR" });
console.log(euro("en-US").format(price));
console.log(new Intl.NumberFormat("en-IN").format(price));

const when = new Date("2026-03-01T22:30:00Z");
const dateIn = (zone) =>
  new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: zone });
console.log(dateIn("UTC").format(when), "|", dateIn("Asia/Tokyo").format(when));

const plural = new Intl.PluralRules("en");
console.log(plural.select(1), plural.select(5));
console.log(new Intl.ListFormat("en").format(["tea", "milk", "rice"]));
```

Output:
```text
€1,234,567.50
12,34,567.5
1 Mar 2026 | 2 Mar 2026
one other
tea, milk, and rice
```

The same moment is already the next day in Tokyo. If you leave the locale out, the settings of the user's computer are used. Make a formatter once and reuse it, because creating one is much slower than using it. In a test, always give the locale and the time zone, or the result depends on the computer.

### Exercise

Write `daysBetween(a, b)` for two texts such as `"2026-02-27"` and `"2026-03-02"`. The answer here is 3.

### Solution

```javascript
function daysBetween(a, b) {
  const day = 24 * 60 * 60 * 1000;
  return Math.round((Date.parse(b) - Date.parse(a)) / day);
}
console.log(daysBetween("2026-02-27", "2026-03-02"));
```

Output:
```text
3
```

A date without a time is read as UTC, and UTC days always have 24 hours in JavaScript, so no clock change disturbs the result.

### Key points

- JSON drops `undefined` and functions, turns dates into strings, and turns `Map` and `Set` into `{}`.
- A `Date` is a number of milliseconds in UTC. A time zone is only used when reading or showing it.
- Months are counted from 0.
- Store UTC in ISO form, and format with `Intl` for the reader's language and zone.

### Questions

Question: What does JSON.stringify do with undefined, functions and dates?
Answer: In an object it leaves out properties that are undefined or functions, and in an array it writes null for them. Dates become ISO strings, because Date has a toJSON method. JSON.parse does not turn them back into dates by itself.

Question: A date shows one day too early for users in America. What is the likely cause?
Answer: A text such as 2026-03-01 is read as midnight UTC, and in a zone behind UTC that moment is still the evening before. Show it with timeZone set to UTC, or handle a plain date as text and not as a moment.

Question: How should a program store times?
Answer: As a moment in UTC, for example ISO text ending in Z, and convert to the user's zone only for showing. For a future local event also store the zone name, because the rules of a zone can change. A plain date such as a birthday stays a date without a time.

Question: Why use Intl instead of formatting numbers yourself?
Answer: The decimal sign, the grouping, the currency position and plural forms differ between languages. Intl has the rules built in and is tested. Your own formatting is correct only for the locale you had in mind.

## Regular expressions in JavaScript
A **regular expression** describes a pattern of text. You use it to test whether a text has the right form, to find parts of it and to replace them. JavaScript writes one between slashes, such as `/\d+/`, or builds one from a string with `new RegExp(text)`.

### The parts of a pattern

| Piece | Matches |
|---|---|
| `\d` `\w` `\s` | a digit, a letter or digit or `_`, a space |
| `\D` `\W` `\S` | the opposite of each |
| `.` | any character except a line break |
| `[abc]` `[a-z]` `[^0-9]` | one of these, a range, anything but these |
| `^` `$` `\b` | start, end, edge of a word |
| `a*` `a+` `a?` `a{2,4}` | 0 or more, 1 or more, 0 or 1, 2 to 4 times |
| `a\|b` | a or b |
| `(...)` `(?:...)` | a group that is remembered, one that is not |
| `(?<name>...)` | a group with a name |
| `a(?=b)` `a(?!b)` | a if b follows, a if b does not follow |

A character with a special meaning needs a backslash to be taken as itself: `\.` is a dot and `\$` is a dollar sign.

### Testing and reading parts

```javascript
const code = /^(?<type>[A-Z]{3})-(?<year>\d{4})-(\d+)$/;
console.log(code.test("INV-2026-042"), code.test("inv-26-1"));
const match = "INV-2026-042".match(code);
console.log(match[0], match[3], match.groups.year);
const { type } = match.groups;
console.log(type, "nothing".match(code));
```

Output:
```text
true false
INV-2026-042 042 2026
INV null
```

`test` answers true or false. `match` gives the full match in place 0 and the groups after it, or `null` when nothing fits. So check for `null` before you read a group. To test a whole text, you need `^` and `$`. Without them, `/\d{4}/` is happy with any text that contains four digits.

### Flags

Letters after the last slash change how the pattern works: `g` finds all matches, `i` ignores upper and lower case, `m` lets `^` and `$` fit each line, `s` lets the dot match line breaks, `u` reads full Unicode characters, and `y` matches only at the current position.

### Finding all matches

```javascript
const text = "tea 3.50, soup 12.00";
console.log(text.match(/\d+\.\d+/g));
for (const found of text.matchAll(/(\w+) (\d+\.\d+)/g)) {
  console.log(found.index, found[1], Number(found[2]));
}
```

Output:
```text
[ '3.50', '12.00' ]
0 tea 3.5
10 soup 12
```

With `g`, `match` gives only the matched texts. `matchAll` also gives the groups and the positions, and it needs the `g` flag.

### Replacing

`replace` can use the groups in its replacement as `$1` or `$<name>`, or take a function that builds the new text.

```javascript
console.log("2026-03-01".replace(/(\d+)-(\d+)-(\d+)/, "$3/$2/$1"));
const template = "Hi {name}, you owe {amount}";
const values = { name: "Mina", amount: "5 EUR" };
console.log(template.replace(/\{(\w+)\}/g, (whole, key) => values[key] ?? whole));
console.log("userFirstName".replace(/[A-Z]/g, (c) => "_" + c.toLowerCase()));
```

Output:
```text
01/03/2026
Hi Mina, you owe 5 EUR
user_first_name
```

Returning `whole` leaves an unknown placeholder as it was. Without `g`, `replace` changes only the first match.

### Greedy and lazy

`*` and `+` take as much as they can. This is called **greedy**. A `?` after them makes them take as little as possible.

```javascript
const html = "<b>one</b> and <b>two</b>";
console.log(html.match(/<b>.*<\/b>/)[0]);
console.log(html.match(/<b>.*?<\/b>/)[0]);
```

Output:
```text
<b>one</b> and <b>two</b>
<b>one</b>
```

This is only an example of the rule. Do not read real HTML with a regular expression. Use `DOMParser`, which understands nesting.

### Three traps

- **State with `g`.** A regular expression with the `g` or `y` flag remembers where it stopped, in `lastIndex`. Calling `test` twice on the same object can give true and then false. Do not use `g` with `test`.
- **User input in a pattern.** `new RegExp(input)` lets a user's dots and brackets act as commands. Escape them first, for example with `input.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")`. Inside a string, each backslash must be written twice.
- **Slow patterns.** Nested repeats such as `/^(\w+)+$/` can take an enormous time on a text that almost fits. An attacker can freeze a server with one short request. Avoid repeats inside repeats and limit the input length.

### Exercise

Write `maskEmail(text)` that hides every email name except its first letter: `"Write to mina@example.com"` becomes `"Write to m***@example.com"`.

### Solution

```javascript
function maskEmail(text) {
  return text.replace(/([\w.+-])[\w.+-]*@([\w.-]+)/g, "$1***@$2");
}
console.log(maskEmail("Write to mina@example.com or a.b@example.org"));
```

Output:
```text
Write to m***@example.com or a***@example.org
```

The first group keeps one character, the middle part is matched but not kept, and the second group keeps the domain. The pattern is loose on purpose. To know that an address really works, send a message to it.

### Key points

- Use `^` and `$` to test a whole text.
- `match` returns `null` when nothing fits, and `matchAll` needs the `g` flag and gives groups.
- Repeats are greedy. Add `?` to make them stop early.
- An expression with `g` keeps `lastIndex`, so do not use it with `test`.
- Escape user input before you put it in `new RegExp`, and avoid nested repeats.

### Questions

Question: Calling the same regular expression with test twice gives true and then false. Why?
Answer: It has the g flag, so it stores the position after the last match in lastIndex and starts the next search there. The second call finds nothing after that position and resets. Remove the g flag for test.

Question: What is the difference between greedy and lazy matching?
Answer: Greedy repeats such as .* take as much text as possible and give back only what is needed for the rest to match. Lazy repeats such as .*? take as little as possible. It matters when the end marker appears more than once.

Question: What is catastrophic backtracking?
Answer: Some patterns with repeats inside repeats can split the same text in a huge number of ways. When the text almost matches, the engine tries them all, and the time grows very fast with the length. Rewrite the pattern without nested repeats and limit the input size.

Question: When should you not use a regular expression?
Answer: For nested formats such as HTML or JSON, which have real parsers. For simple checks, string methods such as includes, startsWith or split are easier to read. A regular expression suits flat patterns of characters.
