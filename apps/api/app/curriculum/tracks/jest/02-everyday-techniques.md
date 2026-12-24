---
title: Async code, mocks and the browser
level: intermediate
---

## Testing errors and async code
Most real functions can fail, and most wait for something. Both need a little care, because it is easy to write a test here that is always green.

### Functions that throw

```javascript
// parse.test.js
import { expect, test } from "vitest";

class ParseError extends Error {}

function parsePrice(text) {
  const match = /^(\d+)\.(\d{2})$/.exec(text);
  if (!match) throw new ParseError(`not a price: ${text}`);
  return Number(match[1]) * 100 + Number(match[2]);
}

test("reads a price", () => {
  expect(parsePrice("12.50")).toBe(1250);
});

test("refuses text without cents", () => {
  expect(() => parsePrice("12")).toThrow(ParseError);
  expect(() => parsePrice("12")).toThrow("not a price: 12");
});
```

`toThrow` needs a **function**. If you write `expect(parsePrice("12"))`, JavaScript calls `parsePrice` before `expect` begins. The error then flies past the matcher and ends the test.

`toThrow` accepts a class, a part of the message, a pattern or an error object. Without a parameter, any error is good, even a typing mistake in the function that throws a `TypeError`. So say which one you expect.

### Functions that return a promise

Make the test function `async` and wait for the call:

```javascript
// users.test.js
import { expect, test } from "vitest";

async function loadUser(id) {
  await new Promise((resolve) => setTimeout(resolve, 5));
  if (id < 1) throw new Error("invalid id");
  return { id, name: "Mina" };
}

test("loads a user", async () => {
  expect(await loadUser(1)).toEqual({ id: 1, name: "Mina" });
});

test("refuses an invalid id", async () => {
  await expect(loadUser(0)).rejects.toThrow("invalid id");
});
```

`.rejects` waits until the promise fails and hands the error to the matcher. `.resolves` does the same for a success. Note the `await` in front of `expect`. With `rejects` you pass the promise itself and no function.

### What happens without await

```javascript
const outcome = [];

async function runTest(name, body) {
  try {
    await body();
    outcome.push(`ok   ${name}`);
  } catch (error) {
    outcome.push(`FAIL ${name}: ${error.message}`);
  }
}

async function check(promise, expected) {
  const value = await promise;
  if (value !== expected) throw new Error(`${value} is not ${expected}`);
}

const slow = () => new Promise((resolve) => setTimeout(resolve, 5, "red"));

await runTest("without await", () => {
  check(slow(), "blue").catch(() => outcome.push("nobody listens"));
});
await runTest("with await", async () => {
  await check(slow(), "blue");
});
console.log(outcome.join("\n"));
```

Output:
```text
ok   without await
nobody listens
FAIL with await: red is not blue
```

The first test has ended and is green before the check has a result. In a real runner, the late failure may appear as "unhandled rejection", perhaps in the middle of another test. Lint rules for promises that nobody waits for, or for matchers without `await`, find this mistake. Newer versions of the runners warn about some cases too.

### Checking that a check has run

If the expectation stands in a `catch` part or in a callback, nobody notices when it never runs. Tell the runner how many you expect:

```javascript
// assertions.test.js
import { expect, test } from "vitest";

test("gives the error a code", async () => {
  expect.assertions(2);
  try {
    await Promise.reject(Object.assign(new Error("gone"), { code: 410 }));
  } catch (error) {
    expect(error).toBeInstanceOf(Error);
    expect(error.code).toBe(410);
  }
});
```

Without the first line, the test would also be green if the promise did not fail. Shorter, and just as safe: `await expect(promise).rejects.toMatchObject({ code: 410 })`.

### Callbacks and events

Old functions report their result by a callback. Turn them into a promise, and the test looks like the others:

```javascript
// event.test.js
import { EventEmitter, once } from "node:events";
import { expect, test } from "vitest";

test("announces the result", async () => {
  const job = new EventEmitter();
  setTimeout(() => job.emit("done", 42), 5);

  const [value] = await once(job, "done");

  expect(value).toBe(42);
});
```

Jest also knows a parameter `done` that you call at the end. Vitest does not support this style. With `done`, a failed expectation inside of a callback often ends in a timeout with a poor message, so promises are better in both.

### Waiting for something that will happen soon

Sometimes there is no promise, only an effect that comes later. Never wait for a fixed time. Vitest has `vi.waitFor(() => expect(list).toHaveLength(3))`, which repeats the check until it passes or a limit of one second is reached. In Jest, a helper of Testing Library with the same name does this.

### Several calls at the same time

If code starts several requests, test that it does not matter which one ends first. Give the stand-ins different delays, or hold the promises in the test and finish them in the order that you want. A classic mistake is a search field that shows the answer to an older question because it arrived last.

### Errors with details

Do not compare only the message. Messages are changed for better wording, and then tests fail without a reason. If the code offers a class or a `code`, check that. Use the message where it is meant for users, because then its wording is part of the behavior.

### Exercise

This test is green although `save` no longer refuses anything. Name the reason and give two repairs: `test("refuses", () => { expect(save({})).rejects.toThrow("name"); })`.

### Solution

The matcher returns a promise that nobody waits for. Repair one: make the function `async` and write `await expect(...)`. Repair two: return the promise, `return expect(save({})).rejects.toThrow("name")`, since the runner waits for a returned promise. The first is easier to read, and it works with several expectations.

### Key points

- `toThrow` needs a function, not the result of a call.
- Say which error you expect, or a typing mistake also passes.
- Write `await` before `expect(promise).rejects` and `.resolves`.
- `expect.assertions(n)` protects checks that might never run.
- Turn callbacks and events into promises.

### Questions

Question: What happens if you forget await in front of an expectation with rejects?
Answer: The test does not wait for the promise. It can end and pass before the result is known, so a function that no longer fails is not noticed. The late error may show up as an unhandled rejection elsewhere.

Question: Why must you pass a function to expect when you use toThrow?
Answer: The matcher must call the function itself to catch the error. If I call it, the error is thrown before expect gets anything, and the test fails with that error.

Question: What is expect.assertions good for?
Answer: It makes the test fail if a different number of expectations ran. This protects tests in which the expectations stand in a catch block or a callback that might not run at all.

Question: How do you wait for an effect that has no promise?
Answer: With a helper that repeats a check until it passes or a time limit is over, such as vi.waitFor. A fixed pause is either too short on a slow machine or wastes time.

## Mock functions and spies
You test a function that registers a user and sends a mail. The test must not send real mail, but it should prove that the function **wants** to send one. For this you hand in a function that only takes notes. Such a stand-in is a **mock function**.

```javascript
// register.test.js
import { expect, test, vi } from "vitest";

async function register(email, { save, sendMail }) {
  const user = await save({ email: email.toLowerCase() });
  await sendMail(user.email, "Welcome");
  return user.id;
}

test("sends a welcome mail to the saved address", async () => {
  const save = vi.fn(async (user) => ({ id: 7, ...user }));
  const sendMail = vi.fn();

  const id = await register("Mina@Example.com", { save, sendMail });

  expect(id).toBe(7);
  expect(sendMail).toHaveBeenCalledTimes(1);
  expect(sendMail).toHaveBeenCalledWith("mina@example.com", "Welcome");
});
```

`vi.fn()` creates a mock function. In Jest it is `jest.fn()`, and all methods have the same names. Without a parameter it returns `undefined`. With a function, it behaves like that function and takes notes in addition.

### How it works

```javascript
function fn(implementation = () => undefined) {
  const mock = (...args) => {
    mock.calls.push(args);
    return (mock.once.shift() ?? implementation)(...args);
  };
  mock.calls = [];
  mock.once = [];
  mock.mockReturnValueOnce = (value) => {
    mock.once.push(() => value);
    return mock;
  };
  return mock;
}

const roll = fn(() => 1).mockReturnValueOnce(6).mockReturnValueOnce(5);
console.log(roll("a"), roll("b"), roll("c"));
console.log(roll.calls);
```

Output:
```text
6 5 1
[ [ 'a' ], [ 'b' ], [ 'c' ] ]
```

In the real one, the notes stand in `mock.calls` and `mock.results` of the function.

### Giving it a behavior

| Method | Effect |
|---|---|
| `mockReturnValue(5)` | always returns 5 |
| `mockReturnValueOnce(5)` | the next call only |
| `mockResolvedValue(user)` | returns a promise with this value |
| `mockRejectedValue(error)` | returns a promise that fails |
| `mockImplementation(fn)` | behaves like this function |

`mockRejectedValueOnce(new Error("busy"))` followed by `mockResolvedValue("ok")` is a complete test bed for code that tries again.

### Checking the calls

| Matcher | Checks |
|---|---|
| `toHaveBeenCalled()` | at least once |
| `toHaveBeenCalledTimes(2)` | exactly this often |
| `toHaveBeenCalledWith(a, b)` | one of the calls had these arguments |
| `toHaveBeenLastCalledWith(a)` | the last call had them |
| `toHaveBeenNthCalledWith(1, a)` | the first call had them |

Arguments are compared by content, and `expect.any(...)` and its relatives work inside. A trap: the mock stores a **reference** to an object. If the code changes the object after the call, you see the changed state in the notes.

### Spies: watching a real method

`vi.spyOn(object, "method")` wraps a method that exists. The original still runs, unless you give another behavior:

```javascript
// spy.test.js
import { afterEach, expect, test, vi } from "vitest";

const clock = { now: () => new Date() };
const isWeekend = () => [0, 6].includes(clock.now().getUTCDay());

afterEach(() => {
  vi.restoreAllMocks();
});

test("knows a Saturday", () => {
  vi.spyOn(clock, "now").mockReturnValue(new Date("2026-05-30T12:00:00Z"));

  expect(isWeekend()).toBe(true);
});

test("the real clock is back", () => {
  expect(vi.isMockFunction(clock.now)).toBe(false);
});
```

A spy changes a shared object, so it must be taken back. That is what `restoreAllMocks` in `afterEach` does.

### Clear, reset, restore

These three words appear in many interviews:

| Call | Notes of calls | Behavior |
|---|---|---|
| `mockClear` | deleted | stays |
| `mockReset` | deleted | removed |
| `mockRestore` | deleted | for spies, the original method is back |

After a reset, a mock of Jest returns `undefined`. Current versions of Vitest go back to the function that you gave to `vi.fn`. To do it for all mocks before each test, set `clearMocks: true`, `mockReset: true` or `restoreMocks: true` in the settings. Pick one for the project, so that nobody has to think about it.

### Do not check too much

A test that checks each call repeats the code in another form. It breaks with every change inside, even if the result is right. Check a call only if the call **is** the purpose: a mail was sent, a payment was started. For everything that returns a value, check the value. And do not replace functions that are quick and have no side effects. Use them.

### Looking into the notes

Sometimes you need an argument itself, for example a callback that your code has registered. `mock.calls[0][1]` gives the second argument of the first call, and you can then call this function in the test. With TypeScript, these values have types if you give the mock the type of the real function.

### Exercise

Write a test for `retry(action)`, which calls `action` up to three times until it succeeds and passes on the last error. Test: success at the second try, and three failures.

### Solution

```javascript
// retry.test.js
import { expect, test, vi } from "vitest";

async function retry(action, attempts = 3) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await action();
    } catch (error) {
      if (attempt === attempts) throw error;
    }
  }
}

test("tries again after a failure", async () => {
  const action = vi
    .fn()
    .mockRejectedValueOnce(new Error("busy"))
    .mockResolvedValue("done");

  await expect(retry(action)).resolves.toBe("done");
  expect(action).toHaveBeenCalledTimes(2);
});

test("gives up after three failures", async () => {
  const action = vi.fn().mockRejectedValue(new Error("busy"));

  await expect(retry(action)).rejects.toThrow("busy");
  expect(action).toHaveBeenCalledTimes(3);
});
```

Here the number of calls is the behavior that you promise, so checking it is right.

### Key points

- `vi.fn()` and `jest.fn()` record calls and return what you tell them.
- `spyOn` watches or replaces a method of a real object and must be restored.
- Clear deletes the notes, reset also the behavior, and restore brings the original back.
- Check calls only for effects such as mail or payment, and results otherwise.

### Questions

Question: What is the difference between mockClear, mockReset and mockRestore?
Answer: Clear forgets the recorded calls. Reset also removes the behavior that was set. Restore works for spies and puts the original method back on the object. I usually let the configuration do one of them before each test.

Question: What is the difference between fn and spyOn?
Answer: `fn` creates a new stand-alone function that I pass in. `spyOn` wraps an existing method of an object, by default still calls it, and must be restored afterwards, because it changes the shared object.

Question: A mock was called with the right object, but the report shows other values. How can that be?
Answer: The mock keeps a reference and no copy. The code changed the object after the call, so the recorded argument shows the later state. I can copy the argument in the implementation of the mock, or let the code create new objects.

Question: What is wrong with a test that checks every call to every mock?
Answer: It describes how the code works and not what it achieves. Each internal change breaks it, and a real mistake in the interplay can pass, because the mocks answer whatever I told them.

## Replacing whole modules
Sometimes you cannot hand in a function, because the code imports it directly:

```javascript
// mailer.js
export async function sendMail(to, subject) {
  throw new Error("this would send real mail");
}
```

```javascript
// orders.js
import { sendMail } from "./mailer.js";

export async function confirmOrder(order) {
  await sendMail(order.email, `Order ${order.id} is confirmed`);
  return { ...order, status: "confirmed" };
}
```

In this case the runner can replace the module for the test file:

```javascript
// orders.test.js
import { beforeEach, expect, test, vi } from "vitest";
import { sendMail } from "./mailer.js";
import { confirmOrder } from "./orders.js";

vi.mock("./mailer.js", () => ({ sendMail: vi.fn() }));

beforeEach(() => {
  vi.clearAllMocks();
});

test("confirms by mail", async () => {
  const order = { id: 5, email: "omar@example.com" };

  await expect(confirmOrder(order)).resolves.toMatchObject({ status: "confirmed" });
  expect(sendMail).toHaveBeenCalledWith(order.email, "Order 5 is confirmed");
});

test("does not confirm without a mail", async () => {
  sendMail.mockRejectedValueOnce(new Error("mail server is down"));

  await expect(confirmOrder({ id: 6 })).rejects.toThrow("mail server is down");
});
```

`vi.mock` takes the path, as seen from the test file, and a function that returns the new content. Test and code now both get the mock when they import `./mailer.js`. In Jest the call is `jest.mock("./mailer", () => ({ sendMail: jest.fn() }))`.

### Why the order in the file does not matter

The mock stands below the imports, but imports run first. How can it work? Both runners move calls of `mock` to the top of the file before they run it. This is called **hoisting**. It has a consequence:

```javascript
const fakeUser = { id: 1 };
vi.mock("./users.js", () => ({ loadUser: () => fakeUser }));    // risky
```

If the module is loaded before `fakeUser` has a value, you get an error such as "Cannot access 'fakeUser' before initialization". In Vitest, create such values with `vi.hoisted`, which is moved to the top as well:

```javascript
// hoisted.test.js
import { expect, test, vi } from "vitest";
import { readFile } from "node:fs/promises";

const { fakeRead } = vi.hoisted(() => ({ fakeRead: vi.fn(async () => "a,b") }));
vi.mock("node:fs/promises", () => ({ readFile: fakeRead, default: {} }));

const columns = async (path) => (await readFile(path, "utf8")).split(",");

test("splits the first line", async () => {
  await expect(columns("any.csv")).resolves.toEqual(["a", "b"]);
  expect(fakeRead).toHaveBeenCalledWith("any.csv", "utf8");
});
```

Jest allows variables in the replacement if their name begins with `mock`, such as `mockUser`. You must then take care yourself that they have a value in time.

### Replacing only a part

```javascript
vi.mock("./dates.js", async (importOriginal) => ({
  ...(await importOriginal()),
  today: () => "2026-05-30",
}));
```

In Jest: `jest.mock("./dates", () => ({ ...jest.requireActual("./dates"), today: () => "2026-05-30" }))`.

This works only for calls that go **through the import**. If a function in `dates.js` calls `today()` in the same file, it uses the original, since inside a module there is no import that could be replaced. This is a very common question. The way out is to put `today` into its own module or to pass it in.

### Without a function

`vi.mock("./mailer.js")` alone replaces every exported function with a mock that returns `undefined`. This is **automocking**. If a folder `__mocks__` beside the module has a file with the same name, that file is used. Such files help when many tests need the same stand-in.

### ES modules in Jest

Jest turns `import` into `require` with a transform, and hoisting is part of it. If you run real ES modules in Jest, hoisting does not work. Then you use `jest.unstable_mockModule` and load the code afterwards with `await import(...)`. The name says that this interface may change. For projects with real ES modules this is a good reason for Vitest.

### Prefer to pass it in

Module mocks tie your test to paths. If you move `mailer.js`, tests break. They also replace the module for the whole file. Compare it with the last lesson, in which `sendMail` was a parameter: no mock of a module, no hoisting, no trap. Use module mocks for code that you cannot change, and for borders such as a payment library. Better still, wrap the foreign library in a small module of your own and replace that one.

### One mock for each file

A replaced module stays replaced for the whole test file. If most tests need the real module and one needs the fake, put that one into a file of its own.

### Exercise

`report.js` exports `format(row)` and `print(rows)`, and `print` calls `format`. A test mocks `format` with a partial module mock, but `print` still uses the real one. Explain it and propose a change.

### Solution

`print` calls `format` as a local name inside the same module, and not by an import. A module mock replaces only what other files import. Move `format` into `format.js` and import it in `report.js`. Or let `print` take the function as a parameter with a default: `print(rows, formatRow = format)`. But ask first whether you need the mock at all. If `format` is quick and has no side effects, test `print` with the real one.

### Key points

- `vi.mock(path, factory)` replaces a module for all imports in this test file.
- The call is moved to the top of the file, so it cannot use later variables.
- `vi.hoisted` creates values that a replacement can use.
- Calls inside the same module are not affected.
- Passing a dependency as a parameter avoids all of this.

### Questions

Question: Why are module mocks moved to the top of the file, and what problem does it cause?
Answer: The module must be replaced before the code under test imports it. Because of this, the replacement can run before variables further down have a value. In Vitest I create them with vi.hoisted, and in Jest their names must begin with mock.

Question: You mocked one function of a module, but another function of the same module still calls the original. Why?
Answer: Inside a module, functions call each other directly and not through an import. The mock changes only what is imported from outside. I move the function to its own module or pass it as a parameter.

Question: How do you mock only one export and keep the others?
Answer: The replacement loads the original, with importOriginal in Vitest or jest.requireActual in Jest, copies its exports and overwrites one of them.

Question: When do you prefer a parameter to a module mock?
Answer: Nearly always when I can change the code. The dependency is visible, the test needs no special tool, and moving files does not break it. Module mocks are for code I cannot change or for foreign libraries at the border.

## Fake timers and dates
A search field waits 300 milliseconds after the last letter. A session ends after 30 minutes. A report is about "this month". Tests should not wait 30 minutes, and they should give the same result in February. **Fake timers** replace the clock and all functions that use it.

### Moving the clock

```javascript
// debounce.test.js
import { afterEach, beforeEach, expect, test, vi } from "vitest";

function debounce(action, wait) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => action(...args), wait);
  };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

test("runs once, after the last call", () => {
  const search = vi.fn();
  const slowSearch = debounce(search, 300);

  slowSearch("p");
  vi.advanceTimersByTime(299);
  slowSearch("pe");
  vi.advanceTimersByTime(299);
  expect(search).not.toHaveBeenCalled();

  vi.advanceTimersByTime(1);
  expect(search).toHaveBeenCalledTimes(1);
  expect(search).toHaveBeenCalledWith("pe");
});
```

`useFakeTimers` replaces `setTimeout`, `setInterval`, `Date` and others. From now on time stands still, and only `advanceTimersByTime` moves it. The test checks 299 and then 300 milliseconds, and it needs no real time. In Jest, replace `vi` with `jest`.

The `afterEach` is not optional. If the fake clock stays on, a later test that waits for a real timer will wait for ever and end with a timeout.

### How such a clock works

```javascript
class FakeClock {
  now = 0;
  #jobs = [];
  setTimeout(run, delay) {
    this.#jobs.push({ at: this.now + delay, run });
  }
  advance(time) {
    const end = this.now + time;
    for (;;) {
      this.#jobs.sort((a, b) => a.at - b.at);
      if (!this.#jobs.length || this.#jobs[0].at > end) break;
      const job = this.#jobs.shift();
      this.now = job.at;
      job.run();
    }
    this.now = end;
  }
}

const clock = new FakeClock();
const tick = () => {
  console.log("tick at", clock.now);
  clock.setTimeout(tick, 400);
};
clock.setTimeout(tick, 400);
clock.advance(1000);
console.log("now", clock.now);
```

Output:
```text
tick at 400
tick at 800
now 1000
```

Jobs that begin during the move run as well, if they fall into the time.

### The most useful functions

| Function | Effect |
|---|---|
| `advanceTimersByTime(ms)` | moves the clock and runs what is due |
| `runAllTimers()` | runs until no timer is left |
| `runOnlyPendingTimers()` | runs only those that wait now |
| `setSystemTime(date)` | sets the date without running timers |
| `getTimerCount()` | number of waiting timers |

With an interval that starts itself again and again, `runAllTimers` never ends, and the runner stops it with an error. Use `runOnlyPendingTimers` or a fixed time there.

### Dates

```javascript
// greeting.test.js
import { afterEach, expect, test, vi } from "vitest";

const isLastDay = (date = new Date()) =>
  new Date(date.getTime() + 86_400_000).getUTCDate() === 1;

afterEach(() => {
  vi.useRealTimers();
});

test.each([
  ["2026-02-28T12:00:00Z", true],
  ["2028-02-28T12:00:00Z", false],
])("%s is the last day of a month: %s", (time, expected) => {
  vi.setSystemTime(new Date(time));

  expect(isLastDay()).toBe(expected);
});
```

In Vitest, `setSystemTime` alone fixes the date. In Jest you must call `useFakeTimers` first. Fix the time zone as well. A test that uses local time passes in one country and fails on a build server that runs in UTC. Set the variable `TZ=UTC` for the test command, or let the code work with UTC.

As the parameter in `isLastDay` shows, you often need no fake clock for dates. Pass the date in, and the test is a plain call.

### Timers and promises together

This is the hard part. Look at code that waits and then goes on:

```javascript
// poll.test.js
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function poll(ask, pause) {
  while (true) {
    const answer = await ask();
    if (answer !== "working") return answer;
    await wait(pause);
  }
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

test("asks again until the job is done", async () => {
  const ask = vi.fn().mockResolvedValue("done").mockResolvedValueOnce("working");

  const result = poll(ask, 1000);
  await vi.advanceTimersByTimeAsync(1000);

  await expect(result).resolves.toBe("done");
  expect(ask).toHaveBeenCalledTimes(2);
});
```

`poll` first waits for the promise of `ask`. Only then does it start the timer. If you use the normal `advanceTimersByTime`, the clock moves before the timer exists, and nothing will ever wake it. The **async form** lets waiting promises run in between. Do not write `await poll(...)` before moving the clock, since the test would then wait for something that only the next line can start.

### What is not replaced

Fake timers change functions in JavaScript. A database, a server in another process or a file system knows nothing about them and still uses real time. If a row gets its time from the database, `setSystemTime` does not help. Vitest and Jest also differ slightly in which functions they replace by default, for example `process.nextTick` and `queueMicrotask`. If a test hangs after you switch the clock on, limit the list with the option `toFake` in Vitest or `doNotFake` in Jest.

### When not to use them

If the waiting time is a parameter of your function, a test can pass 1 millisecond and needs no fake clock. For code with many promises and one short pause, this is often the clearer way. Fake timers are strongest where the time itself is the rule: a session that ends, a pause between attempts, a delay after typing.

### Exercise

A token is valid for 60 seconds. `isValid(token)` compares `token.createdAt + 60_000 > Date.now()`. Write a test that checks the last valid and the first invalid millisecond.

### Solution

```javascript
// token.test.js
import { afterEach, expect, test, vi } from "vitest";

const createToken = () => ({ createdAt: Date.now() });
const isValid = (token) => token.createdAt + 60_000 > Date.now();

afterEach(() => {
  vi.useRealTimers();
});

test("is valid for less than 60 seconds", () => {
  vi.useFakeTimers();
  const token = createToken();

  vi.advanceTimersByTime(59_999);
  expect(isValid(token)).toBe(true);

  vi.advanceTimersByTime(1);
  expect(isValid(token)).toBe(false);
});
```

Moving the fake clock also moves `Date.now()`, so timers and dates always fit together.

### Key points

- Fake timers replace timers and dates, and time moves only when you say so.
- Always go back to real timers in `afterEach`.
- Use the async form when promises and timers mix.
- Fix the time zone, and pass dates in where you can.

### Questions

Question: What can happen to other tests if you do not switch back to real timers?
Answer: The fake clock moves only when a test advances it. A later test that waits for a real timeout, directly or in a library, never goes on and fails with a time limit error.

Question: A test with fake timers hangs, although you advance the time. The code awaits a promise before it sets the timer. What do you do?
Answer: At the moment of the advance, the timer does not exist yet. I use the async form, such as advanceTimersByTimeAsync, which lets waiting promise callbacks run between the steps, and I await the result only afterwards.

Question: A date test passes on your computer and fails on the build server. What is the likely reason?
Answer: Another time zone, or the test uses the real date. I fix the time with setSystemTime or pass the date in, and set the zone of the test run, for example with TZ=UTC.

Question: Why does runAllTimers fail with setInterval?
Answer: An interval always creates the next timer, so there is never a moment without timers. The runner stops after a large number of steps. I advance by a fixed time or run only the pending timers.

## Testing code that uses the network
A function calls an API with `fetch`. The test must not depend on a server somewhere. But the interesting part is exactly there: addresses, headers, error statuses. You have three ways, from quick to realistic.

### Way 1: replace fetch

```javascript
// weather.test.js
import { afterEach, expect, test, vi } from "vitest";

async function temperature(city) {
  const query = new URLSearchParams({ city });
  const response = await fetch(`https://weather.example.com/now?${query}`);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`weather service: ${response.status}`);
  return (await response.json()).celsius;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

const answer = (body, status = 200) => {
  const fake = vi.fn(async () => Response.json(body, { status }));
  vi.stubGlobal("fetch", fake);
  return fake;
};

test("asks for the city and returns the value", async () => {
  const fetch = answer({ celsius: 21 });

  await expect(temperature("New Delhi")).resolves.toBe(21);
  expect(fetch).toHaveBeenCalledWith(
    "https://weather.example.com/now?city=New+Delhi",
  );
});

test("returns null for an unknown city", async () => {
  answer({ error: "unknown" }, 404);
  await expect(temperature("Nowhere")).resolves.toBeNull();
});

test("reports a failure of the service", async () => {
  answer({}, 503);
  await expect(temperature("Pune")).rejects.toThrow("weather service: 503");
});
```

Use a real `Response` object, which Node.js has built in. If you return a hand-made `{ json: () => ... }`, the code can use a property that you forgot, and `ok` is suddenly undefined. The helper creates a new `Response` for each call, because a body can be read only once.

In Jest, set `global.fetch = jest.fn(...)` and restore it afterwards. In the environment for browser pages, Jest may lack `Response`, so run such tests in the Node environment.

The weakness: the test knows that the code uses `fetch`. If you change to another library, all tests break, although the behavior is the same.

### Way 2: catch the request

The library **Mock Service Worker**, MSW, catches requests one level deeper, whatever library sent them. You describe answers by address:

```javascript
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll } from "vitest";

const server = setupServer(
  http.get("https://weather.example.com/now", ({ request }) => {
    const city = new URL(request.url).searchParams.get("city");
    return HttpResponse.json({ city, celsius: 21 });
  }),
);

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
```

In a single test, `server.use(...)` adds another answer, for example an error. `onUnhandledRequest: "error"` makes the test fail if the code asks for an address that you did not describe. So no real request slips out. The same descriptions work in the browser during development.

### Way 3: a real server

For a client of your own service, or for the service itself, start a real server on a free port:

```javascript
// server.test.js
import { once } from "node:events";
import { createServer } from "node:http";
import { afterAll, beforeAll, expect, test } from "vitest";

const app = createServer((request, response) => {
  const signedIn = request.headers.authorization === "Bearer good";
  response.writeHead(signedIn ? 200 : 401, { "content-type": "application/json" });
  response.end(JSON.stringify(signedIn ? { name: "Mina" } : { error: "sign in" }));
});

let base;
beforeAll(async () => {
  app.listen(0);
  await once(app, "listening");
  base = `http://localhost:${app.address().port}`;
});
afterAll(() => {
  app.close();
});

test("refuses a request without a token", async () => {
  const response = await fetch(`${base}/me`);

  expect(response.status).toBe(401);
  await expect(response.json()).resolves.toEqual({ error: "sign in" });
});

test("returns the user", async () => {
  const headers = { authorization: "Bearer good" };
  const response = await fetch(`${base}/me`, { headers });

  await expect(response.json()).resolves.toEqual({ name: "Mina" });
});
```

Port 0 means "any free port", so several test files can run side by side. With Express you often see the library **supertest**, which does the start and the request in one step: `await request(app).get("/me").expect(401)`.

### Which way?

| You test | Way |
|---|---|
| a small client function | replace `fetch` or MSW |
| components of a page that load data | MSW |
| your own HTTP service | real server |
| that the foreign service has not changed | a separate test against it, at night |

All stand-ins share one danger: they answer as you **believe** the service answers. If the real one changes, your tests stay green. Describe the answers with a shared schema or types, or have a contract test.

### Cases that people forget

Success is one test. Then come: status 500, an answer that is no JSON, an empty list, a network error (`fetch` rejects with a `TypeError`), and an answer that never comes. For the last one, test that your code ends with a time limit.

### Look at the request as well

A stand-in accepts every request, even a wrong one. So check what was sent: the method, the address, the token and the body. For JSON bodies, turn the text back into an object before you compare, because the order of fields in the text has no meaning.

If many functions talk to the same service, put the address, the token and the handling of errors into one small client of your own. Then only this client needs tests with HTTP, and the rest of the program receives the client as a parameter and is tested with a simple object.

### Exercise

`temperature` should throw "weather service is not reachable" if the network fails. How do you make the stand-in behave like a broken network? Which status do you use?

### Solution

None. A broken network has no status, since no answer came. `fetch` rejects: `vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")))`. With MSW it is `HttpResponse.error()`. The function needs a `try` around `fetch` alone, so that errors in its own code are not turned into the same message.

### Key points

- Replace `fetch` with a function that returns real `Response` objects.
- MSW catches requests of any library and refuses unknown addresses if you tell it.
- Test your own service with a real server on port 0.
- Stand-ins show your belief about a service, so check the contract as well.

### Questions

Question: What are the disadvantages of mocking fetch directly?
Answer: The test depends on how the code sends requests, so changing the library breaks it. Hand-made response objects also lack parts of the real ones. MSW or a real test server works at the level of HTTP and avoids both.

Question: How do you test an HTTP service that you wrote?
Answer: I start it in the test on a free port and send real requests with fetch or supertest. I check the status, the body and the effects, with a test database behind it. The rules below have their own unit tests.

Question: All tests with mocked answers are green, but production fails after the other team changed its API. What is missing?
Answer: A check that the mocked answers still fit the real service. That can be a contract test, types generated from the shared API description, or a small nightly test against the real service.

Question: How do you simulate a network failure?
Answer: The stand-in for fetch rejects with a TypeError, or MSW returns HttpResponse.error(). A status such as 500 is something else, because then an answer did arrive.

## Testing pages and components
A component is good if a user can do something with it. So a test should do what a user does: find the button by its text, click it, and read what appears.

### A page without a browser

Tests run in Node.js, where there is no `document`. **jsdom** is a library that builds a page in memory: elements, events, forms. A faster one with fewer features is happy-dom. You switch it on for a file with a comment at the top:

```javascript
// counter.test.js
// @vitest-environment jsdom
import { beforeEach, expect, test } from "vitest";

function mountCounter(root) {
  root.innerHTML = '<button>Add</button> <p role="status">0 items</p>';
  let count = 0;
  root.querySelector("button").addEventListener("click", () => {
    count += 1;
    root.querySelector("p").textContent = `${count} items`;
  });
}

beforeEach(() => {
  document.body.innerHTML = '<main id="app"></main>';
  mountCounter(document.querySelector("#app"));
});

test("counts clicks", () => {
  document.querySelector("button").click();
  document.querySelector("button").click();

  expect(document.querySelector("[role=status]").textContent).toBe("2 items");
});
```

For Jest, install `jest-environment-jsdom` and write `/** @jest-environment jsdom */` at the top. For a whole project, set `environment: "jsdom"` in the settings.

### Testing Library

The family of packages called **Testing Library** finds elements the way people do, by role, label or text. With React:

```jsx
// login.test.jsx
// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";

function Login({ onLogin }) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const submit = (event) => {
    event.preventDefault();
    if (name.trim() === "") setError("Please enter a name");
    else onLogin(name.trim());
  };
  return (
    <form onSubmit={submit}>
      <label>
        Name <input value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <button>Sign in</button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}

afterEach(cleanup);

test("passes on the name", () => {
  const onLogin = vi.fn();
  render(<Login onLogin={onLogin} />);

  fireEvent.change(screen.getByLabelText("Name"), { target: { value: " Mina " } });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

  expect(onLogin).toHaveBeenCalledWith("Mina");
});

test("asks for a name", () => {
  render(<Login onLogin={vi.fn()} />);

  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

  expect(screen.getByRole("alert").textContent).toBe("Please enter a name");
});
```

`render` puts the component into the page, `screen` searches in it, and `cleanup` removes it after the test. With global test functions, the clean-up happens by itself.

For real typing, prefer the package `@testing-library/user-event`. `await user.type(field, "Mina")` sends all events of a keyboard, one letter after the other, while `fireEvent` sends just one event.

### get, query and find

| Prefix | Nothing found | Use |
|---|---|---|
| `getBy...` | throws an error | the element must be there now |
| `queryBy...` | returns `null` | to show that it is **not** there |
| `findBy...` | waits up to one second, then fails | it appears later, use `await` |

All exist with `All` for several elements. `expect(screen.queryByRole("alert")).toBeNull()` is right, whereas `getByRole` would already throw.

Search in this order: `getByRole` with a name, `getByLabelText`, `getByText`, and only at the end `getByTestId`. If a button cannot be found by role and name, blind users cannot find it either. So the test shows a real defect.

### More readable checks

The package `@testing-library/jest-dom` adds matchers such as `toBeVisible()`, `toBeDisabled()`, `toHaveValue("Mina")` and `toHaveAccessibleName("Sign in")`. You import it once in a setup file: `import "@testing-library/jest-dom/vitest"`.

### What jsdom cannot do

jsdom has **no layout**. It draws nothing, every element has the size 0, and nothing covers anything. It loads no pages, and it does not scroll. So it cannot answer "Is the button visible on a phone?" or "Does the menu cover the text?". Functions such as `matchMedia` or `IntersectionObserver` are missing, and you must provide a stand-in.

For such questions you need a real browser. Vitest has a **browser mode** that runs component tests in one. For whole journeys through the app, use an end to end tool such as Playwright or Cypress.

### Do not test the inside

Do not check the state of a component, the names of its functions, or how often it was drawn. A user does not see these. If you replace `useState` with another solution, a good test stays green.

### One test, one story

A good component test tells a short story: a person opens the form, forgets the name, and sees a message. Avoid tests such as "renders without crashing", since any other test already shows that.

### Exercise

A component shows "Loading" and then a list from the server. Which queries do you use to check that the list appears and "Loading" is gone?

### Solution

`expect(await screen.findAllByRole("listitem")).toHaveLength(3)` waits for the list. After it, `expect(screen.queryByText("Loading")).toBeNull()`. The order matters. If you check `queryByText` first, "Loading" may still be there, and `getAllByRole` at the start would throw, because the data has not arrived.

### Key points

- jsdom builds a page in memory, without layout and without drawing.
- Find elements by role, label and text, as people do.
- `getBy` throws, `queryBy` returns null, `findBy` waits.
- Test what users see and do, not the inner state.
- Questions about size, position and covering need a real browser.

### Questions

Question: What is the difference between getBy, queryBy and findBy?
Answer: `getBy` returns the element or throws at once. `queryBy` returns null when nothing is found, so it suits checks that something is absent. `findBy` returns a promise and waits until the element appears.

Question: A jsdom test says that a button is visible, but in the browser another box covers it. Why did the test not notice?
Answer: jsdom has no layout engine. It knows the elements and simple style rules, but no sizes and positions. Whether something is covered can only be checked in a real browser.

Question: Why does Testing Library recommend finding elements by role?
Answer: Role and name are what users and screen readers perceive. They change less often than classes and structure. If the query fails, the element is probably not accessible, and that is a useful finding.

Question: What is the difference between fireEvent and user-event?
Answer: `fireEvent` sends exactly one event. `user-event` imitates the whole action, for example focus, key down, input and key up for each letter, and it refuses to click disabled elements. So it finds more real problems.

## Snapshots and your own matchers
Some results are awkward to describe by hand: a long error text, a generated file, the settings that a function builds. A **snapshot** stores the result at the first run and compares it at each later run.

### In a file or in the test

```javascript
// summary.test.js
import { expect, test } from "vitest";

function summary(order) {
  const lines = order.items.map(({ name, count }) => `- ${count} x ${name}`);
  return [`Order ${order.id}`, ...lines].join("\n");
}

test("lists all items", () => {
  const items = [{ name: "pen", count: 2 }, { name: "pad", count: 1 }];
  const order = { id: 7, items };

  expect(summary(order)).toMatchInlineSnapshot(`
    "Order 7
    - 2 x pen
    - 1 x pad"
  `);
});
```

With `toMatchInlineSnapshot()` you leave the parentheses empty, and the runner writes the text into your test file at the first run. Readers see at once what is expected.

`toMatchSnapshot()` writes into a file `__snapshots__/summary.test.js.snap` beside the test. Commit this file, since it is part of the test. `toMatchFileSnapshot("out.html")` in Vitest compares with a file of its own, which suits large outputs that have their own file type.

### When the output changes

A changed output makes the test fail and shows the difference. Now **you** decide. Is it a mistake? Repair the code. Is it wanted? Update with `npx vitest -u` or `npx jest -u`, or press `u` in watch mode.

On a build server, missing snapshots are not written, and the test fails instead (`--ci` for Jest). Otherwise a forgotten file would never be noticed.

### Values that always change

```javascript
// ticket.test.js
import { expect, test } from "vitest";

test("creates a ticket", () => {
  const id = crypto.randomUUID();
  const ticket = { id, createdAt: new Date(), topic: "printer" };

  expect(ticket).toMatchSnapshot({
    id: expect.any(String),
    createdAt: expect.any(Date),
  });
});
```

The object in the parentheses says which fields are only checked by type.

### Why snapshots have a bad name

A snapshot of a whole page has 400 lines. Each change of a class name breaks it. After the third time, people press `u` without reading. From then on the snapshot protects nothing. It stores whatever the code does, mistakes included.

A second weakness: it does not say what is important. "Expected 400 lines to be like these" tells the next reader nothing about the purpose.

Rules that keep them useful:

- Keep them short, best inline, up to about ten lines.
- Use them for texts, messages and generated output, not for whole pages.
- Remove or fix random values.
- Review changes of snapshots like code.
- If you can name the property that matters, write a normal matcher.

### Your own matchers

If the same long check appears in many tests, give it a name:

```javascript
// matcher.test.js
import { expect, test } from "vitest";

expect.extend({
  toBeCents(received) {
    const pass = Number.isInteger(received) && received >= 0;
    return {
      pass,
      message: () =>
        `expected ${received} ${pass ? "not " : ""}to be a whole, positive amount`,
    };
  },
});

test("prices are whole cents", () => {
  expect(1250).toBeCents();
  expect(12.5).not.toBeCents();
});

test("the message helps", () => {
  expect(() => expect(-1).toBeCents()).toThrow("expected -1 to be a whole");
});
```

A matcher returns an object with `pass` and a function for the message. With `.not`, the runner turns `pass` around. The message must fit both cases, and that is what the condition inside does. Register matchers in a setup file, so that all tests know them. With TypeScript you also extend the type of the expectations.

The last test shows a good habit: check that your tool really fails when it should. A matcher that is always happy would make many tests worthless at once.

### Reviewing a changed snapshot

Treat the difference like code. For each changed line ask which change of the source caused it. If you find a line that you cannot explain, stop and look for the reason. In a pull request, put the update of snapshots into the same commit as the change that needs it. A commit with the title "update snapshots" and 60 files tells the reviewer nothing.

### Exercise

A test takes a snapshot of the whole answer of an API: 60 lines with ids, times and names. It fails after each change of the test data. What do you write in its place?

### Solution

Ask what the test is for. If the point is the form, check the form: `toMatchObject` with the three important fields, `expect.any(String)` for the id, and `toHaveLength` for the list. If the point is the text for the user, take a short inline snapshot of only this text. For the complete form of the API, a schema is the better tool, because it describes rules and not one example.

### Key points

- A snapshot stores the output and compares later runs with it.
- Commit snapshot files, and let the build fail when one is missing.
- Large snapshots are updated without reading, so keep them short or inline.
- `expect.extend` gives a name and a good message to a repeated check.
- Check that a matcher of your own can fail.

### Questions

Question: Why do large snapshots lose their value over time?
Answer: They change with nearly every edit and are too long to review, so people update them without looking. Mistakes are then stored as the expected result. They also do not show which part matters.

Question: What do you do when a snapshot test fails?
Answer: I read the difference first. If the change is a mistake, I repair the code. If it is wanted, I update the snapshot and commit it together with the change, so that the review shows both.

Question: What must a custom matcher return?
Answer: An object with pass, which says whether the check succeeded, and a function that creates the message. The message should make sense for the normal and for the negated form.

Question: For which outputs are snapshots a good choice?
Answer: For short texts and generated output that is hard to describe with single checks, such as an error message, a formatted report or a piece of generated code. The output must be stable, without random ids and dates.
