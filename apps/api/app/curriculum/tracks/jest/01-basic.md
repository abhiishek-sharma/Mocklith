---
title: The basics
level: basic
---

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

### Key points

- It checks whether both sides are the same object, not whether the content is equal.

### Questions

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

### Key points

- The test does not wait for the promise, so it can end and pass before the check has a result.

### Questions

Question: What happens if you leave out await in front of an expect that uses rejects?
Answer: The test does not wait for the promise, so it can end and pass before the check has a result. A function that no longer rejects would not be noticed in that test.
