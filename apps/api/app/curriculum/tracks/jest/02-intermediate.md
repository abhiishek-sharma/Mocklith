---
title: Going further
level: intermediate
---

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

### Key points

- The module must be replaced before the code under test imports it.

### Questions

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

### Key points

- The fake clock moves only when a test advances it.

### Questions

Question: What can happen to other tests if you do not switch back to real timers?
Answer: The fake clock moves only when a test advances it. A later test that waits for a real timeout or a library timer then never continues and fails with a time limit error.
