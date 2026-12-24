---
title: Jest and Vitest
group: tools
summary: Test JavaScript and TypeScript with clear checks, mocks and controlled time.
aliases: Jest, Vitest, jest.js
---

# Basic

## Tests, checks and matchers
Jest and Vitest run JavaScript tests and share almost the same style. `test` names a case, `describe` groups cases, and `expect(value)` with a matcher checks a result. The two matchers to learn first are `toBe` and `toEqual`. `toBe` asks whether both sides are the very same value, so two separate objects with equal content fail. `toEqual` compares content deeply. Use `toBe` for numbers and strings, and `toEqual` for objects and arrays. `toEqual` ignores properties that are `undefined`. `toStrictEqual` does not. For decimal numbers use `toBeCloseTo`, since `0.1 + 0.2` is not exactly `0.3`. Vitest wants you to import these functions unless you turn on globals, while Jest provides them by default.

```javascript
import { expect, test } from "vitest"; // not needed in Jest

test("builds an order line", () => {
  const line = { name: "pen", total: 0.1 + 0.2 };
  expect(line.name).toBe("pen");
  expect(line.total).toBeCloseTo(0.3);
  expect([line.name]).toEqual(["pen"]);
});
```

Question: When does toBe fail although two objects look the same?
Answer: It checks whether both sides are the same object, not whether the content is equal. Two separate objects with the same fields fail, so use toEqual to compare the content.

## Testing async code
Code that waits for something returns a promise, and the test must wait for it too. Make the test function `async` and `await` the call. To check a promise directly, use `await expect(promise).resolves` or `.rejects`. If you forget to await or return the promise, the test can finish before the check runs, and a broken function looks fine. For errors in normal code, pass a function: `expect(() => parse("x")).toThrow()`. If you call `parse("x")` yourself inside `expect`, the error is thrown before the matcher can see it. When checks sit inside a callback, `expect.assertions(1)` makes the test fail if they never ran.

```javascript
import { expect, test } from "vitest";

async function loadUser(id) {
  if (id < 1) throw new Error("Invalid id");
  return { id, name: "Mina" };
}

test("loads a user", async () => {
  expect(await loadUser(1)).toEqual({ id: 1, name: "Mina" });
});

test("refuses a bad id", async () => {
  await expect(loadUser(0)).rejects.toThrow("Invalid id");
});
```

Question: What happens if you leave out await in front of an expect that uses rejects?
Answer: The test does not wait for the promise, so it can end and pass before the check has a result. A function that no longer rejects would not be noticed in that test.

# Intermediate

## Mock functions and mock modules
A mock function records how it was called and can return what you choose. Create one with `vi.fn()` in Vitest or `jest.fn()` in Jest. `vi.spyOn(object, "method")` wraps an existing method, and `vi.mock("./mailer")` replaces a whole module. Calls to mock a module are moved to the top of the file, above the imports. That is needed so the module is replaced before it is loaded, but it means the replacement cannot use variables that you define further down. Reset mocks between tests, or the calls from one test are counted in the next. Clearing removes the recorded calls. Resetting also removes the behavior you gave the mock. If you can pass a dependency as an argument, do that, since it needs no module mocks at all.

```javascript
import { beforeEach, expect, test, vi } from "vitest";

const send = vi.fn();
beforeEach(() => send.mockReset());

function register(email, sendMail) {
  sendMail(email, "Welcome");
}

test("sends one welcome mail", () => {
  register("sam@example.com", send);
  expect(send).toHaveBeenCalledTimes(1);
  expect(send).toHaveBeenCalledWith("sam@example.com", "Welcome");
});
```

Question: Why are module mocks moved to the top of the file, and what problem does it cause?
Answer: The module must be replaced before the code under test imports it. Because of this move, the replacement runs before your own variables have values, so it cannot use variables defined later in the file.

## Fake timers
Code that waits, such as a retry after ten seconds, should not make a test wait ten seconds. Fake timers replace `setTimeout`, `setInterval` and the clock with versions that move only when you say so. Call `vi.useFakeTimers()`, start the code, then use `vi.advanceTimersByTime(10_000)`. Jest has the same functions on `jest`. You can also set the date, which makes tests about "today" stable. Go back to real timers after each test, or later tests stop at a promise that never ends. When timers and promises mix, use the async form, such as `advanceTimersByTimeAsync`, which lets waiting promise code run between the steps.

```javascript
import { afterEach, beforeEach, expect, test, vi } from "vitest";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

test("hides the message after three seconds", () => {
  const hide = vi.fn();
  setTimeout(hide, 3000);

  vi.advanceTimersByTime(2999);
  expect(hide).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(hide).toHaveBeenCalledTimes(1);
});
```

Question: What can happen to other tests if you do not switch back to real timers?
Answer: The fake clock moves only when a test advances it. A later test that waits for a real timeout or a library timer then never continues and fails with a time limit error.

# Advanced

## Snapshots and their cost
A snapshot test stores the output of a value in a file on the first run and compares later runs with it. It is quick to write and good for output that is hard to describe by hand, such as an error message or the result of a code generator. The weakness is review. When a large snapshot changes, people press update without reading, and then the snapshot records the bug as correct. Keep snapshots small, or use inline snapshots, which are stored in the test itself where reviewers see them. Remove dates, random ids and other values that change.

Commit snapshot files, and let the build server fail when one is missing instead of writing it. If you can name the property that matters, a direct check is better, because it tells the next reader what must be true. A snapshot only says that something is different from before.

```javascript
import { expect, test } from "vitest";

function formatError(field, rule) {
  return `${field}: ${rule}`;
}

test("formats a field error", () => {
  expect(formatError("email", "is required")).toMatchInlineSnapshot(
    `"email: is required"`,
  );
});
```

Question: Why do large snapshots tend to lose their value over time?
Answer: They change with nearly every edit and are too long to review, so people update them without looking. A bug is then stored as the expected result, and nothing in the snapshot says which part really matters.

## Environments, isolation and choosing a runner
Tests run in Node, where there is no page. For components, a simulated environment such as jsdom provides `document`. It does no layout and draws nothing, so sizes are zero, and a test about scrolling or visibility proves little there. Use a real browser for that. Each test file gets its own set of modules, so state in one file does not reach another. Loading those modules again for each file is a large part of the run time. Imports through an index file that loads the whole app make every test slow, so import only what you need. If a suite is stable only with one worker, the files share something outside, such as a port or a database.

Vitest uses the Vite configuration and treats ES modules and TypeScript as normal, so it suits projects that already use Vite. Jest has a long history and many plugins, but its support for native ES modules has long needed an experimental Node option, and otherwise a transform turns them into CommonJS. Neither runner checks types when it runs TypeScript with the usual transforms, so run the type checker as a separate step.

Question: A test with jsdom says that an element is visible, but users cannot see it because another box covers it. Why did the test not notice?
Answer: Jsdom has no layout engine and draws nothing, so it does not know sizes, positions or what covers what. Checks that depend on layout need a real browser.
