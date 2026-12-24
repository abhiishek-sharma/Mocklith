---
title: Security, debugging and testing
level: advanced
---

## Security basics for JavaScript programs
Code in a browser runs on a computer that belongs to the user, and next to text that strangers wrote. Two rules follow. The server must not trust anything that comes from the browser. And the page must not treat data as code.

### Cross-site scripting

In a **cross-site scripting** attack (XSS), an attacker gets their own JavaScript to run in your page. It then has all the rights of your page: it can read what the user sees, send requests in the user's name, and copy data.

It happens when text is put into the page as HTML. A comment, a user name, a part of the address: any of them can carry code.

```javascript
const name = new URLSearchParams(location.search).get("name");
greeting.innerHTML = `Hello ${name}`; // unsafe
greeting.textContent = `Hello ${name}`; // safe
```

A link with `?name=<img src=x onerror=...>` is enough to attack everyone who clicks it. The defense has layers:

- Put data into the page with `textContent`, or let your framework do it. Frameworks escape text by default, and each has one marked way around it. Search your code for that and for `innerHTML`.
- If users may write formatted text, clean the HTML with a well tested library that keeps only allowed tags. Do not write your own.
- Check addresses that users give. `link.href = "javascript:..."` runs code on a click. Allow only `http:` and `https:`.
- Never pass data to `eval`, `new Function` or `setTimeout` with a string.
- Send a **Content Security Policy** header. It tells the browser from where scripts may load, and by default it blocks scripts written inside the HTML. It limits the damage when something slips through.

If you build HTML as text, for example on a server, escape each value:

```javascript
const escapes = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};
const escapeHtml = (value) =>
  String(value).replace(/[&<>"']/g, (char) => escapes[char]);
function html(parts, ...values) {
  return parts.reduce(
    (text, part, i) => text + escapeHtml(values[i - 1]) + part,
  );
}
const comment = '<b onclick="steal()">hi</b>';
console.log(html`<p class="note">${comment}</p>`);
```

Output:
```text
<p class="note">&lt;b onclick=&quot;steal()&quot;&gt;hi&lt;/b&gt;</p>
```

`html` is a **tag function**. It receives the fixed parts of the template and the values separately, so it can treat them differently. Escaping depends on the place. This version is right for text and for attributes in quotes, but not inside a `script` tag or an address.

### Requests from other sites

In **cross-site request forgery** (CSRF), another site makes the user's browser send a request to yours. The browser adds your cookies by itself, so your server believes that the user wanted it. The defenses are cookies with `SameSite=Lax` or `Strict`, a secret token in each form that the other site cannot know, and never changing data on a GET request.

Compare the two: XSS runs code **inside** your page. CSRF only sends requests from **outside**, without seeing the answers.

### Checks and secrets belong on the server

Hiding a button is not a protection. Anyone can call your server directly. So the server checks for every request who the user is and whether they may do this. The same holds for prices: a shop that takes the total from the browser will sell cheaply.

All code and all settings in a bundle can be read by everybody. A secret key in it is public. Keep such keys on your server and let the browser ask your server.

### Prototype pollution

Code that copies nested data key by key can be tricked with the key `__proto__`. If the copy follows it, it reaches `Object.prototype`, and a property set there appears on **every** object.

```javascript
function unsafeMerge(target, source) {
  for (const key in source) {
    if (typeof source[key] === "object" && source[key] !== null) {
      target[key] ??= {};
      unsafeMerge(target[key], source[key]);
    } else {
      target[key] = source[key];
    }
  }
  return target;
}
unsafeMerge({}, JSON.parse('{"__proto__": {"isAdmin": true}}'));
console.log({}.isAdmin);
delete Object.prototype.isAdmin;
console.log({}.isAdmin);
```

Output:
```text
true
undefined
```

Refuse the keys `__proto__`, `constructor` and `prototype`, use a `Map` for data with unknown keys, and check input against a list of expected fields.

### Packages

Your project runs the code of hundreds of strangers. Install few packages and check their exact names, because attackers publish names with small spelling changes. Commit the lock file, use `npm ci` on build servers, run `npm audit`, and update regularly in small steps. For a script loaded from another server, add an `integrity` attribute, so that the browser refuses a changed file.

### Smaller points

- `Math.random()` is not random enough for secrets. Use `crypto.randomUUID()` or `crypto.getRandomValues(...)`.
- When a page receives messages with `window.addEventListener("message", ...)`, check `event.origin` first.
- Do not write tokens or personal data to the console or to an error report.

### Exercise

Write `safeLink(text)` that returns the address if it is a valid `http` or `https` address, and `"#"` otherwise.

### Solution

```javascript
function safeLink(text) {
  try {
    const url = new URL(text);
    return ["http:", "https:"].includes(url.protocol) ? url.href : "#";
  } catch {
    return "#";
  }
}
console.log(safeLink("https://example.com/a"));
console.log(safeLink("javascript:alert(1)"), safeLink(" JaVaScRiPt:alert(1)"));
```

Output:
```text
https://example.com/a
# #
```

The `URL` class reads the address in the same way as the browser, so capital letters or spaces do not fool it. A list of allowed schemes is safer than a list of forbidden ones.

### Key points

- XSS runs an attacker's code in your page. Insert data as text and add a Content Security Policy.
- CSRF abuses cookies that the browser adds by itself. Use `SameSite` and tokens.
- The server checks every request. Nothing in a browser bundle is secret.
- Refuse keys such as `__proto__` when you merge data from outside.
- Use `crypto` for random secrets.

### Questions

Question: What is the difference between XSS and CSRF?
Answer: In XSS the attacker's script runs inside your page and can read and do everything the user can. In CSRF another site makes the browser send a request with the user's cookies, but it cannot read the answer. Escaping and a Content Security Policy fight the first, SameSite cookies and tokens the second.

Question: A framework escapes text by default. How can XSS still happen?
Answer: Through the ways around it: inserting raw HTML, addresses that start with javascript:, code that uses innerHTML directly, or an unsafe third party script. Data placed inside a script tag or a style also needs other treatment than normal text.

Question: Where do you keep the API key of a paid service that your page uses?
Answer: On the server. Everything in the browser bundle or in its requests can be read by the user. The page calls your own server, which checks the user, applies limits, and calls the service with the key.

Question: What is prototype pollution?
Answer: Input with a key such as __proto__ reaches code that merges or sets nested properties, and changes Object.prototype. All objects then seem to have the new property, which can switch on a right such as isAdmin. Block these keys and check the shape of input.

## Debugging step by step
**Debugging** means finding out why a program does something else than you expect. Beginners change lines until the error is gone. It is faster to work like a detective: collect facts, make a guess, test it.

### A method that works

1. **Repeat it.** Find the shortest list of steps that shows the problem every time.
2. **Read the message.** The first line says what happened. The stack says where. Look for the topmost line that is in your own code.
3. **Find the first wrong value.** The place where the program fails is often far from the place where the data went wrong. Go backwards from the failure.
4. **Cut the problem in half.** Check a value in the middle. If it is right there, the mistake is in the second half.
5. **Change one thing** and test again. Undo it if it did not help.
6. **Write a test** that failed before the repair, so that the problem cannot come back.

If it worked last week, `git bisect` finds the commit that broke it, by the same halving method.

### Reading a stack

```text
TypeError: Cannot read properties of undefined (reading 'price')
    at lineTotal (cart.js:12:23)
    at Array.map (<anonymous>)
    at cartTotal (cart.js:18:9)
    at HTMLButtonElement.onCheckout (page.js:40:15)
```

Read from the bottom: a click on a button called `onCheckout`, which called `cartTotal`, which used `map`, which called `lineTotal`. In line 12 something before `.price` was `undefined`. The word in the message is the property that was read, not the variable that is missing. So look at the item in the list, and then ask who put it there.

| Message | Look for |
|---|---|
| `x is not defined` | a spelling mistake or a missing import |
| `Cannot read properties of undefined` | the value before the dot |
| `x is not a function` | a wrong name, a wrong import, or a value of another type |
| `x is not iterable` | an object or `undefined` in a loop, a spread or a destructuring |
| `Unexpected token '<' ... is not valid JSON` | the server sent an HTML page, often an error page |
| `Failed to fetch` | network, address, or CORS |

### More than console.log

```javascript
const cart = [{ name: "tea", price: 5 }, { name: "soup" }];
console.log({ size: cart.length, first: cart[0] });
console.table(cart);
console.assert(cart[1].price !== undefined, "price is missing", cart[1]);
console.count("lineTotal called");
console.trace("who called this?");
console.time("load"); // ... console.timeEnd("load")
```

Putting variables in braces, as in the second line, prints their names too. One trap: the browser console shows a **live** object. If you print an object and change it afterwards, opening it later shows the changed state. Print a copy with `structuredClone(object)` when that matters.

### Breakpoints

A **breakpoint** pauses the program at a line, and you can look at every variable. In the Sources panel, click on a line number, or write `debugger;` in the code. When it pauses, you can:

- **Step over**: run this line and stop at the next.
- **Step into**: go into the function that is called.
- **Step out**: finish this function and return to its caller.
- Look at the call stack and click on a caller to see its variables.
- Type any expression in the console, with the variables of this place.

A **conditional breakpoint** (right click on the line number) pauses only when an expression is true, such as `item.id === 42`. A **logpoint** prints without a change to the code. You can also pause on every thrown error, on a DOM change of one element, or on a request to a certain address.

For Node.js, start the program with `node --inspect-brk app.js` and connect the browser's tools or your editor.

### Network and asynchronous problems

In the Network panel, check four things in order: was the request sent, to the right address, with the right body, and what did the server answer? This shows at once on which side the mistake is.

When a value is "sometimes" wrong, suspect the order of events. Print a short line with the time at each start and end, and slow the network down in the tools. A bug that appears only with a slow network is a race.

### When everything looks right

- Is the code you read the code that runs? Print a new word at the start of the file. A cache or a failed build may serve an old version.
- Is it the right type? `"5"` and `5` look the same in many outputs. Print `typeof value`.
- Say aloud, line by line, what the code does. Many mistakes are found in the middle of the explanation.
- Make the smallest program that still fails. Often the cause shows itself on the way.

### Exercise

`getTotal` returns `NaN` for some carts. Find the reason, say how you would find it with tools, and repair it.

```javascript
const getTotal = (items) =>
  items.reduce((sum, item) => sum + item.price * item.quantity, 0);
```

### Solution

`NaN` comes from a calculation with a value that is no number. If one item lacks `quantity`, then `price * undefined` is `NaN`, and it spreads through the whole sum. A conditional breakpoint with `Number.isNaN(item.price * item.quantity)` stops at the first bad item.

```javascript
function getTotal(items) {
  let sum = 0;
  for (const [index, item] of items.entries()) {
    const line = item.price * item.quantity;
    if (Number.isNaN(line)) {
      throw new TypeError(`item ${index} has no valid price or quantity`);
    }
    sum += line;
  }
  return sum;
}
console.log(getTotal([{ price: 5, quantity: 2 }]));
try {
  getTotal([{ price: 5, quantity: 1 }, { price: 3 }]);
} catch (error) {
  console.log(error.message);
}
```

Output:
```text
10
item 1 has no valid price or quantity
```

Using 0 for a missing quantity would hide the problem and give a wrong total. The real repair is where the bad item was created.

### Key points

- Repeat the problem, read the message, find the first wrong value, and change one thing at a time.
- In a stack, look for the topmost line of your own code.
- Use breakpoints with conditions instead of many prints.
- The browser console shows live objects, so print a copy.
- The Network panel shows whether the mistake is in the page or on the server.

### Questions

Question: How do you approach a bug that you cannot explain?
Answer: First make it repeatable with the fewest steps. Then read the error and stack, and compare the real values with what I expect, halving the area each time until I find the first wrong value. I change one thing at a time and add a test for the repaired case.

Question: What does "Unexpected token '<' in JSON" usually mean?
Answer: The code tried to parse an HTML page as JSON. The server probably answered with an error page or a sign-in page. Check the status and the body in the Network panel, and check response.ok before you parse.

Question: You print an object before changing it, but the console shows the changed values. Why?
Answer: The browser console keeps a reference to the object and reads its properties when you open it. By then the object has changed. Print a copy, or a single property, to see the state at that moment.

Question: When is a conditional breakpoint better than console.log?
Answer: When a line runs many times and only one case is wrong. The program pauses exactly at that case, and you can look at all variables and callers without changing the code and starting again.

## Testing JavaScript code
A test is a small program that runs your code and checks the result. Tests let you change code without fear, because they tell you in seconds what you broke. They also show other people how your code is meant to be used.

### A first test

Node.js has a test runner built in. Other popular runners have almost the same shape.

```javascript
// price.test.js
import test from "node:test";
import assert from "node:assert/strict";
import { discount } from "./price.js";

test("takes ten percent off", () => {
  assert.equal(discount(200, 10), 180);
});

test("refuses a percentage above 100", () => {
  assert.throws(() => discount(200, 150), RangeError);
});
```

```bash
node --test
node --test --watch
```

The first test follows three steps: **arrange** the data, **act** by calling the code, **assert** the result. For the second one, pass a function to `assert.throws`. If you called `discount` directly, it would throw before the check began.

`assert.equal` in strict mode compares with `Object.is`, so it works like `===` but treats `NaN` as equal to itself. For arrays and objects use `assert.deepEqual`, which compares the content.

```javascript
import assert from "node:assert/strict";
const a = { id: 1, tags: ["x"] };
const b = { id: 1, tags: ["x"] };
assert.deepEqual(a, b);
try {
  assert.equal(a, b);
} catch (error) {
  console.log(error.name);
}
await assert.rejects(async () => {
  throw new Error("no network");
}, /network/);
console.log("checks done");
```

Output:
```text
AssertionError
checks done
```

An `async` test must return or `await` its promise. If it does not, the test ends before the check and passes, whatever happens later.

### What to test

- The normal case.
- The edges: empty list, zero, one item, the largest allowed value.
- Wrong input: which error comes?
- Every bug you repair.

Test what the function **promises** and not how it works inside. A test that checks private details breaks with every improvement of the code. Give each test a name that says the rule, such as "an empty cart costs nothing".

### Replacing the outside world

Code that calls the network, reads the clock or uses random numbers is hard to test. Pass these things in, as in the lesson on classes. The test then gives a fake version.

```javascript
import assert from "node:assert/strict";
import { mock } from "node:test";

async function remind(user, { now, send }) {
  const hours = (now() - user.lastSeen) / 3_600_000;
  if (hours < 24) return false;
  await send(user.email, "We miss you");
  return true;
}
const day = 24 * 3_600_000;
const send = mock.fn(async () => {});
const user = { email: "mina@example.com", lastSeen: 0 };

assert.equal(await remind(user, { now: () => day - 1, send }), false);
assert.equal(send.mock.callCount(), 0);
assert.equal(await remind(user, { now: () => day, send }), true);
assert.deepEqual(send.mock.calls[0].arguments, ["mina@example.com", "We miss you"]);
console.log("all fine");
```

Output:
```text
all fine
```

`mock.fn` makes a function that remembers its calls. Words you will hear: a **stub** gives fixed answers, a **mock** or **spy** also records how it was called, and a **fake** is a simple working version, such as a store in memory.

Do not replace everything. If every part is a mock, the test only checks your mocks.

Runners can also control time. With `mock.timers.enable({ apis: ["setTimeout"] })` and `mock.timers.tick(500)`, half a second passes at once.

### Levels of tests

| Level | Tests | Speed | Number |
|---|---|---|---|
| Unit | one function or class | very fast | many |
| Integration | several parts together, such as a route and a database | medium | some |
| End to end | the whole program in a real browser | slow | few, for the main paths |

For user interfaces, find elements as a user would, by their role or visible text, and check what the user sees. For a whole path, such as "sign in and buy", a browser automation tool clicks through a real browser.

### Tests that sometimes fail

A **flaky** test passes and fails without a change in the code. People stop believing in tests when this happens. The usual causes are real time, random data, the order of tests, shared state and fixed waiting times. Create fresh data for each test (`beforeEach`), wait for a condition and not for a number of milliseconds, and set the time zone.

### Coverage

**Coverage** tells you which lines ran during the tests. Low coverage shows what is not tested. High coverage does not prove that the results were checked. Use it to find holes and not as a goal.

### Exercise

Write the function `splitName(text)` that returns `{ first, last }`, and tests for `"Mina Rao"`, `"Mina"` and `"  Mina   Rao "`. Use `assert` directly, so that it runs as one file.

### Solution

```javascript
import assert from "node:assert/strict";

function splitName(text) {
  const [first = "", ...rest] = text.trim().split(/\s+/);
  return { first, last: rest.join(" ") };
}
const cases = [
  ["Mina Rao", { first: "Mina", last: "Rao" }],
  ["Mina", { first: "Mina", last: "" }],
  ["  Mina   Rao ", { first: "Mina", last: "Rao" }],
  ["", { first: "", last: "" }],
];
for (const [input, expected] of cases) {
  assert.deepEqual(splitName(input), expected, `input: "${input}"`);
}
console.log(cases.length, "cases passed");
```

Output:
```text
4 cases passed
```

A table of cases keeps the test short, and a new case is one new line. The empty text was not asked for, but it is the edge that breaks most often.

### Key points

- Arrange, act, assert. One rule per test, with a name that states the rule.
- `deepEqual` compares content, and `equal` compares identity for objects.
- Await promises in tests, or a failing check is missed.
- Pass in the clock, the network and random numbers, so a test can replace them.
- Many unit tests, some integration tests, and a few tests of the whole path.

### Questions

Question: What makes code easy to test?
Answer: Small functions whose result depends only on their arguments, and outside things such as the network, clock and storage passed in as parameters. Logic is kept apart from drawing and input. Then a test needs no browser and no complicated preparation.

Question: What is the difference between unit, integration and end to end tests?
Answer: A unit test checks one function or class alone and is very fast. An integration test checks that several parts work together, for example code and database. An end to end test drives the whole program like a user, which is slow, so it is used for the most important paths.

Question: An async test passes although the code is broken. What is a likely reason?
Answer: The test does not await or return the promise. It ends before the assertion runs, so the failure comes too late or is ignored. Make the test function async and await every call and every rejects check.

Question: Is 100 percent coverage a good goal?
Answer: Not by itself. Coverage shows that a line ran, not that its result was checked. It is useful for finding code without tests. Good checks of edges and errors matter more than the last few percent.
