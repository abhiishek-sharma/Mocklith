---
title: First tests
level: basic
---

## A test runner and your first test
You wrote a function that calculates the price of an order. You try it in the console with two values, and it works. Next week somebody changes it, and nobody tries it again. A **test** is a small program that tries the function for you, each time, in a second.

A **test runner** finds the test files, runs them, compares results and reports failures. This course covers the two most used ones for JavaScript: **Jest** and **Vitest**. They look nearly the same, so you learn both at once. Differences are named where they matter.

### Installing

For a project that uses Vite or modern ES modules, take Vitest:

```bash
npm install --save-dev vitest
```

For Jest:

```bash
npm install --save-dev jest
```

Then add a script to `package.json`: `"test": "vitest"` or `"test": "jest"`. After that, `npm test` starts it.

### The function and its test

```javascript
// price.js
export function totalCents(lines) {
  let total = 0;
  for (const { cents, count } of lines) total += cents * count;
  return total >= 5000 ? total : total + 490;
}
```

Orders below 50.00 pay 4.90 for delivery. The test stands beside it in a file with `.test.` in its name, since both runners look for such names:

```javascript
// price.test.js
import { expect, test } from "vitest";
import { totalCents } from "./price.js";

test("adds the delivery fee to a small order", () => {
  const total = totalCents([{ cents: 300, count: 2 }]);
  expect(total).toBe(1090);
});

test("delivers for free from 5000 cents", () => {
  const total = totalCents([{ cents: 2500, count: 2 }]);
  expect(total).toBe(5000);
});
```

- `test` takes a name and a function. `it` is another name for the same thing.
- `expect(value)` wraps the result, and `.toBe(1090)` is a **matcher** that compares it. If the comparison fails, the matcher throws an error, and the test counts as failed.
- The name describes the behavior. You will read it when it fails.

In Jest, `test` and `expect` exist everywhere without an import. Vitest wants the import, unless you switch on `globals: true` in the settings. The import has an advantage: editors know the types.

### What you see

With `npx vitest run`, or `npx jest`, you get a list of files with a check mark and a summary. If you change `>=` to `>` in the function, the second test fails:

```text
 FAIL  price.test.js > delivers for free from 5000 cents
AssertionError: expected 5490 to be 5000

- Expected
+ Received

- 5000
+ 5490
```

"Expected" is what you wrote in the matcher, "received" is what the function gave. The output also shows the line in the test file.

The second test uses exactly 5000 on purpose. Mistakes live at the borders, and a test with 9000 would not have noticed this one.

### The parts of a test

Good tests have three parts: prepare the data, call the function once, check the result. Leave an empty line between them if the test is longer. If you need the word "and" in the name, you probably have two tests.

### The core of a runner

There is no magic in it. This program shows the principle:

```javascript
const results = [];

function test(name, body) {
  try {
    body();
    results.push(`ok   ${name}`);
  } catch (error) {
    results.push(`FAIL ${name}: ${error.message}`);
  }
}

function expect(received) {
  return {
    toBe(expected) {
      if (!Object.is(received, expected)) {
        throw new Error(`expected ${received} to be ${expected}`);
      }
    },
  };
}

test("adds numbers", () => expect(1 + 2).toBe(3));
test("adds decimals", () => expect(0.1 + 0.2).toBe(0.3));
console.log(results.join("\n"));
```

Output:
```text
ok   adds numbers
FAIL adds decimals: expected 0.30000000000000004 to be 0.3
```

A test passes if nothing is thrown. Remember this sentence, since it explains many surprises. A test without any `expect` is green, too.

### Jest or Vitest?

| Question | Jest | Vitest |
|---|---|---|
| ES modules and TypeScript | need a transform or extra settings | work directly |
| settings | own file | shares the file of Vite |
| names | `jest.fn()`, `jest.mock()` | `vi.fn()`, `vi.mock()` |
| functions without import | yes | only with `globals: true` |
| typical use | older projects, React Native | projects with Vite, new projects |

Whoever knows one can use the other after an hour. In a project that has one of them, stay with it unless there is a real reason.

### Exercise

Write a function `initials(name)` that turns `"mina rao"` into `"MR"`. Write three tests: a normal name, a name with three parts, and a name with two spaces in the middle. Think about which test finds a mistake in `name.split(" ")`.

### Solution

```javascript
// initials.test.js
import { expect, test } from "vitest";

function initials(name) {
  const parts = name.split(" ").filter((part) => part !== "");
  return parts.map((part) => part[0].toUpperCase()).join("");
}

test("takes the first letters", () => {
  expect(initials("mina rao")).toBe("MR");
});

test("takes all parts of a long name", () => {
  expect(initials("lena maria stein")).toBe("LMS");
});

test("ignores extra spaces", () => {
  expect(initials("omar  haddad")).toBe("OH");
});
```

With two spaces, `split(" ")` gives an empty part in the middle, and `""[0]` is `undefined`, so the function would throw. The third test finds this, and the first two do not.

### Key points

- A runner finds files with `.test.` in the name, runs them and reports failures.
- A test passes if its function throws nothing.
- `expect(received).toBe(expected)`: keep this order, or the report is misleading.
- Test values at the borders of a rule.
- Jest and Vitest share nearly the whole style, with `jest` and `vi` as the names of their helpers.

### Questions

Question: When does a test in Jest or Vitest pass?
Answer: When its function ends without throwing an error, and, if it returns a promise, when that promise is fulfilled. Matchers throw when the comparison fails. So a test without an expectation passes too.

Question: What are the main differences between Jest and Vitest?
Answer: Vitest uses the pipeline of Vite, so ES modules and TypeScript work without extra setup, and it shares the configuration of the app. Jest is older, has globals by default and needs a transform for TypeScript and ES modules. The way to write tests is nearly the same.

Question: Why is the value 5000 a better test than 9000 for "free from 5000"?
Answer: Typical mistakes are at the border, such as > in place of >=. With 9000 both versions give the same result, so the test would not notice the mistake.

## Matchers that explain failures
You could check everything with `expect(a === b).toBe(true)`. When it fails, the report says "expected false to be true", and you know nothing. A fitting matcher shows both values and the difference.

### Same value or same content

```javascript
// equality.test.js
import { expect, test } from "vitest";

test("compares values and content", () => {
  const user = { id: 1, tags: ["new"] };
  const copy = { id: 1, tags: ["new"] };

  expect(user.id).toBe(1);
  expect(user).not.toBe(copy);
  expect(user).toEqual(copy);
  expect({ id: 1, name: undefined }).toEqual({ id: 1 });
  expect({ id: 1, name: undefined }).not.toStrictEqual({ id: 1 });
});
```

- `toBe` asks whether both are the very same value, by the rules of `Object.is`. Two objects are never the same, even with equal content.
- `toEqual` compares the content, through all levels. It ignores properties that are `undefined`.
- `toStrictEqual` is stricter: it sees `undefined` properties, holes in arrays, and different classes.

Use `toBe` for numbers, texts, booleans and "is it the same object?". Use `toEqual` or `toStrictEqual` for objects and arrays.

### A table to look things up

| Matcher | Checks |
|---|---|
| `toBeNull()`, `toBeUndefined()`, `toBeDefined()` | exactly this |
| `toBeTruthy()`, `toBeFalsy()` | as in an `if` |
| `toBeGreaterThan(3)`, `toBeLessThanOrEqual(5)` | order of numbers |
| `toBeCloseTo(0.3)` | decimal numbers, to two digits by default |
| `toMatch(/pen/)` | a text fits a pattern |
| `toContain("a")` | an array or text contains the value |
| `toContainEqual({ id: 1 })` | an array has an item with this content |
| `toHaveLength(3)` | length of an array or text |
| `toHaveProperty("address.city", "Pune")` | a property at a path |
| `toMatchObject({ id: 1 })` | the object contains at least this |
| `toBeInstanceOf(Date)` | created from this class |
| `toThrow("not found")` | a function throws, see the lesson on errors |

`.not` in front turns every matcher around.

### Decimal numbers

`0.1 + 0.2` is `0.30000000000000004`. With `toBe(0.3)` the test fails, although nobody made a mistake. `toBeCloseTo(0.3)` accepts small differences, and `toBeCloseTo(0.3, 5)` is stricter with five digits. For money, calculate in cents and use `toBe`.

### Only the part that matters

An answer has twenty fields, and your test is about two. If you compare everything, the test breaks with each new field. Say what matters:

```javascript
// partial.test.js
import { expect, test } from "vitest";

const createOrder = (item) => ({
  id: crypto.randomUUID(),
  item,
  createdAt: new Date(),
  history: [{ status: "open", by: "system" }],
});

test("a new order is open", () => {
  const order = createOrder("pen");

  expect(order).toMatchObject({ item: "pen", history: [{ status: "open" }] });
  expect(order).toEqual({
    id: expect.any(String),
    item: "pen",
    createdAt: expect.any(Date),
    history: expect.arrayContaining([expect.objectContaining({ by: "system" })]),
  });
});
```

The helpers `expect.any`, `expect.anything`, `expect.stringContaining`, `expect.objectContaining` and `expect.arrayContaining` are **asymmetric matchers**. They stand in the place of a value and accept everything that fits. You will need them often with mocks.

`toMatchObject` treats arrays strictly: the number of items must fit, only the objects inside may have more fields.

### Order of lists

`toEqual([1, 2])` fails for `[2, 1]`. If the order has no meaning, sort before you compare, or check `toHaveLength` together with `arrayContaining`. The second alone would also accept extra items.

### How a deep comparison works

```javascript
function equals(a, b) {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].every((key) => equals(a[key], b[key]));
}

console.log(equals({ a: [1, { b: 2 }] }, { a: [1, { b: 2 }] }));
console.log(equals({ a: 1 }, { a: 1, b: undefined }));
console.log(equals([], {}));
console.log(equals(NaN, NaN), equals(0, -0));
```

Output:
```text
true
true
false
true false
```

The second line shows why `toEqual` ignores `undefined`: a missing property also reads as `undefined`. The last line shows the special cases of `Object.is`. `NaN` equals itself here, and `0` and `-0` are different. The second one surprises people when a calculation gives `-0` and `toBe(0)` fails.

### Better messages

`expect` takes a second parameter in Vitest, a text that appears in the failure: `expect(row.total, row.name).toBe(5)`. That is useful in loops. Jest does not have it. There, use the table form of tests, which gives each case its own name.

### Exercise

Which matcher fits? a) A list of users contains one with the id 7. b) A function returns the same array that it was given and no copy. c) An average is 2.333... d) A text is not empty. e) An object has exactly the fields `a` and `b`, and `c` must not exist, not even as `undefined`.

### Solution

a) `toContainEqual(expect.objectContaining({ id: 7 }))`. b) `toBe(input)`, since you ask for the same object. c) `toBeCloseTo(7 / 3)`. d) `not.toBe("")`, which is clearer than `toBeTruthy`. e) `toStrictEqual({ a: 1, b: 2 })`.

### Key points

- `toBe` is for the same value, `toEqual` for equal content.
- `toStrictEqual` also notices `undefined` properties and classes.
- Use `toBeCloseTo` for decimal numbers.
- `toMatchObject` and `expect.any` check only what matters.
- A precise matcher gives a useful message when it fails.

### Questions

Question: When does toBe fail although two objects look the same?
Answer: It checks whether both are the very same object. Two separate objects with equal content fail. For the content I use toEqual.

Question: What is the difference between toEqual and toStrictEqual?
Answer: `toEqual` ignores properties with the value undefined and does not compare classes. `toStrictEqual` notices both, and also holes in arrays. I use the strict one when a missing field and an undefined field must not be mixed up.

Question: How do you test an object that contains a random id and a date?
Answer: I check the stable fields with toMatchObject, or use expect.any(String) and expect.any(Date) in the places that change. If the values matter, I pass the id generator and the clock into the function, so that the test controls them.

Question: Why is expect(list.includes(x)).toBe(true) worse than expect(list).toContain(x)?
Answer: When it fails, the first only says that false is not true. The second prints the list and the missing value, so I see the reason without starting a debugger.

## Groups, hooks and tables of cases
Ten tests in a file are a list. Fifty are a mess. The runners give you tools for order: groups, code that runs before each test, and tables for many similar cases.

### describe

`describe` puts tests in a group, and groups can stand in groups. The names are joined in the report: `cart > with a voucher > takes 10 percent off`.

```javascript
// cart.test.js
import { beforeEach, describe, expect, test } from "vitest";

class Cart {
  #lines = [];
  add(cents) {
    this.#lines.push(cents);
  }
  total(percent = 0) {
    const sum = this.#lines.reduce((total, cents) => total + cents, 0);
    return Math.round((sum * (100 - percent)) / 100);
  }
}

describe("cart", () => {
  let cart;

  beforeEach(() => {
    cart = new Cart();
  });

  test("starts with a total of zero", () => {
    expect(cart.total()).toBe(0);
  });

  describe("with two items", () => {
    beforeEach(() => {
      cart.add(1000);
      cart.add(505);
    });

    test("adds the prices", () => {
      expect(cart.total()).toBe(1505);
    });

    test("rounds after the discount", () => {
      expect(cart.total(10)).toBe(1355);
    });
  });
});
```

### Hooks

| Hook | Runs |
|---|---|
| `beforeEach` | before each test of the group and its inner groups |
| `afterEach` | after each test, even if it failed |
| `beforeAll` | once before the first test of the group |
| `afterAll` | once after the last |

Outer `beforeEach` run before inner ones. With `afterEach` it is the other way around, from inside to outside.

`beforeEach` creates a **new** cart each time. If you created it once at the top, the first test would leave its items for the second. Tests must not depend on each other. So use `beforeAll` only for things that are expensive and are not changed, such as a started server or a large file.

Too much in hooks makes tests hard to read, because the reader must search for the values. A small function such as `cartWith(1000, 505)`, called in the test, is often clearer than three levels of `beforeEach`.

### Code directly in describe

A trap: the body of `describe` runs at once when the file is loaded, to **collect** the tests. The tests run afterwards. So do not prepare data for tests in the body, except for fixed values.

```javascript
const tests = [];
const log = [];
const describe = (_name, body) => body();
const test = (name, body) => tests.push({ name, body });

describe("order of steps", () => {
  log.push("describe begins");
  test("first", () => log.push("first test"));
  test("second", () => log.push("second test"));
  log.push("describe ends");
});
for (const { body } of tests) body();
console.log(log.join(", "));
```

Output:
```text
describe begins, describe ends, first test, second test
```

### Many cases, one test

```javascript
// shipping.test.js
import { expect, test } from "vitest";

function shipping(cents) {
  if (cents <= 0) return 0;
  return cents < 5000 ? 490 : 0;
}

test.each([
  { cents: 0, fee: 0 },
  { cents: 1, fee: 490 },
  { cents: 4999, fee: 490 },
  { cents: 5000, fee: 0 },
])("an order of $cents costs $fee for delivery", ({ cents, fee }) => {
  expect(shipping(cents)).toBe(fee);
});
```

Each row becomes its own test with its own name, so you see which one failed, and the others run all the same. A loop with several `expect` in one test would stop at the first failure. `$cents` puts the value into the name. For rows written as arrays, use `%s`, `%i` and `%j` in the name.

Use tables for the same behavior with different values. If you need an `if` inside the test, the cases are too different, so write separate tests.

### Only, skip and todo

- `test.only` runs only this test of the file. Good while you search for a mistake.
- `test.skip` leaves a test out. Write the reason beside it.
- `test.todo("refuses negative counts")` is a reminder without code, which the report lists.
- `test.skipIf(condition)` and `test.runIf(condition)` exist in Vitest.

A forgotten `test.only` in the main branch switches off all other tests of the file, and the build stays green. In a build server, Vitest refuses `only` by default. For Jest there are lint rules that find it.

### How to choose names

A group carries the name of the thing or the situation: "cart", "with a voucher". A test completes the sentence with a behavior: "rounds after the discount". Avoid "should work" and "test 3". If you read only the names in the report, you should learn the rules of the program.

### Exercise

These two tests pass together and fail if you run the second alone. Why? How do you repair them?

```javascript
const list = [];
test("adds an item", () => {
  list.push("pen");
  expect(list).toHaveLength(1);
});
test("finds the item", () => {
  expect(list.indexOf("pen")).toBe(0);
});
```

### Solution

The second test needs what the first one left behind. Create the list for each test, and let each test prepare what it needs:

```javascript
// list.test.js
import { beforeEach, expect, test } from "vitest";

let list;
beforeEach(() => {
  list = ["pen"];
});

test("adds an item", () => {
  list.push("pad");
  expect(list).toEqual(["pen", "pad"]);
});

test("finds an item", () => {
  expect(list.indexOf("pen")).toBe(0);
});
```

Now each one runs alone, in any order.

### Key points

- `describe` groups tests, and its body runs before all tests.
- `beforeEach` gives every test a fresh start, and `afterEach` cleans up even after a failure.
- Use `beforeAll` only for expensive things that no test changes.
- `test.each` makes one named test from each row.
- Do not let `test.only` reach the main branch.

### Questions

Question: In which order do nested beforeEach and afterEach hooks run?
Answer: The beforeEach hooks run from the outer group to the inner one, then the test, and then the afterEach hooks from the inner group to the outer one.

Question: Why is beforeEach usually better than beforeAll?
Answer: Each test gets its own fresh data, so no test can disturb another, and every test can run alone. beforeAll is for expensive things that are only read, such as a running server.

Question: What is the advantage of test.each over a loop inside one test?
Answer: Every row is a separate test with its own name. If one fails, the others still run, and the report shows exactly which value was wrong. A loop stops at the first failed expectation.

Question: The build is green, but a broken function was not noticed. The file has a good test for it. What may have happened?
Answer: Perhaps another test in the file is marked with test.only, so the good test did not run, or it is skipped. It can also lack an await or an expectation. I look at the number of tests that ran, not only at the color.

## Running, filtering and reading failures
You will start your tests thousands of times. Knowing the commands well saves more time than any clever matcher.

### Watching

During work, let the runner watch the files. After each save it runs only the tests that are affected by the change. It finds these by following the imports.

| Task | Vitest | Jest |
|---|---|---|
| run once | `npx vitest run` | `npx jest` |
| watch | `npx vitest` | `npx jest --watch` |
| files whose path contains "cart" | `npx vitest cart` | `npx jest cart` |
| tests whose name fits | `npx vitest -t "discount"` | `npx jest -t "discount"` |
| tests for changed files | `npx vitest --changed` | `npx jest --onlyChanged` |
| stop at the first failure | `npx vitest --bail 1` | `npx jest --bail` |
| all names in the report | `--reporter=verbose` | `--verbose` |
| page with a view of all tests | `npx vitest --ui` | none built in |

`--watch` in Jest needs Git, since it asks which files have changed. `--watchAll` always runs everything. In watch mode, single keys have a meaning: `a` for all, `f` for the failed ones, `p` for a path, `t` for a name, `q` to quit.

On a build server, Vitest notices the environment and runs once. With Jest, use no watch option there.

### Reading a failure

```text
 FAIL  cart.test.js > cart > with two items > rounds after the discount
AssertionError: expected 1354 to be 1355 // Object.is equality

- Expected
+ Received

- 1355
+ 1354

 ❯ cart.test.js:42:32
```

Read from the top: file, group, name, then the difference, then the place. For large objects the report shows only the changed lines, minus for expected and plus for received.

If the error is not a failed matcher but something like `TypeError: Cannot read properties of undefined`, look at the first line of the list of calls that lies in your own code.

### Finding the cause

1. Run only this test, with a path and `-t`, or with `test.only`.
2. If it passes alone and fails with the others, tests share something: a variable, a mock, a fake clock, a database.
3. Print the value. `console.log` works in tests, and the output stands beside the name of the test.
4. Use the debugger. Editors have a button beside each test. On the terminal:

```bash
npx vitest --inspect-brk --no-file-parallelism cart
node --inspect-brk node_modules/jest/bin/jest.js --runInBand cart
```

Then open the inspection page of a Chromium browser or connect your editor. The second option keeps everything in one process, so that the debugger reaches your code. Because the program stands still, the time limit of a test can end it. Raise it while you debug.

### Time limits

A test may take 5 seconds by default. Then it fails with a message about a timeout. In most cases the reason is not slow code but a promise that never ends: a missing answer, a fake clock that nobody moves, or a `done` callback that is never called. Only if something is really slow, give a larger limit: `test("name", async () => {...}, 20_000)`.

### Which files belong to it?

By default, Vitest takes files such as `*.test.js` and `*.spec.ts`. Jest does so too, and also everything in folders with the name `__tests__`. Both leave out `node_modules`. If a new test does not run, check its name first.

A common structure puts the test beside the code:

```text
src/
  cart.js
  cart.test.js
  price.js
  price.test.js
  testing/
    orders.js        helpers that several tests share
```

The helper file has no `.test.` in its name, or the runner would complain that it holds no tests.

### In package.json

```json
{
  "scripts": {
    "test": "vitest run",
    "test:watch": "vitest",
    "test:coverage": "vitest run --coverage"
  }
}
```

With `npm test -- cart` you pass options through npm. Everything after the two dashes goes to the runner.

### Exercise

`npx jest -t "adds"` reports "Tests: 40 skipped, 2 passed", and it takes as long as the full run. Why does it not get faster? Which command is better if you know the file?

### Solution

`-t` filters by name, and names are known only after a file has been loaded. So every file is loaded with all its imports, and then most tests are skipped. Give the path as well: `npx jest cart -t "adds"`. Then only files whose path contains "cart" are loaded.

### Key points

- Watch mode runs only the tests that a change affects.
- Filter by path first, and then by name with `-t`.
- Read a failure from the name to the difference to the line.
- A test that passes alone and fails with others shares state.
- A timeout usually means that a promise never ends.

### Questions

Question: A test passes alone but fails when the whole file runs. What do you look for?
Answer: Shared state: variables outside of the tests, mocks that were not reset, a fake clock left on, or rows in a database. I create everything new in beforeEach and undo changes in afterEach.

Question: How does watch mode know which tests to run?
Answer: The runner follows the imports. It knows which test files depend on a changed file, directly or through others, and runs only these.

Question: A test ends with a timeout after five seconds. Do you raise the limit?
Answer: Not at first. Usually something never happens, for example a promise that is never resolved or a fake timer that is not moved. I raise the limit only if the work is really slow and cannot be avoided.

Question: Why is filtering by name alone not faster?
Answer: The runner must load each file to learn the names of its tests, and loading with all imports takes most of the time. A filter by path avoids loading the other files.
