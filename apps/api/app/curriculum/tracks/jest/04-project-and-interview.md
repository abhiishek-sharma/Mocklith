---
title: Project and interview preparation
level: advanced
---

## Project: test a voucher service from rule to page
You build a small feature with its tests: a customer enters a voucher code, and the price goes down. The feature has a rule, a service that calls an API, and a form. Each part needs another kind of test.

### Step 1: the rule

Requirements: a voucher has a percentage, may have a smallest order value, and an end date. It is valid through the whole last day in UTC. The price never goes below zero and is rounded to whole cents.

```javascript
// voucher.js
export function applyVoucher(cents, voucher, now) {
  const end = new Date(`${voucher.lastDay}T23:59:59.999Z`);
  if (now > end) return { cents, problem: "expired" };
  if (cents < (voucher.minimum ?? 0)) return { cents, problem: "too_small" };
  return { cents: Math.round((cents * (100 - voucher.percent)) / 100) };
}
```

`now` is a parameter, so no fake clock is needed. The borders are the last moment of the day and the exact minimum:

```javascript
// voucher.test.js
import { describe, expect, test } from "vitest";
import { applyVoucher } from "./voucher.js";

const MAY = new Date("2026-05-10T09:00:00Z");
const voucher = (changes = {}) => ({
  percent: 10,
  lastDay: "2026-05-31",
  ...changes,
});

describe("applyVoucher", () => {
  test.each([
    { cents: 1000, percent: 10, result: 900 },
    { cents: 1005, percent: 10, result: 905 },
    { cents: 999, percent: 100, result: 0 },
  ])("$percent percent off $cents gives $result", ({ cents, percent, result }) => {
    const price = applyVoucher(cents, voucher({ percent }), MAY);
    expect(price).toEqual({ cents: result });
  });

  test.each([
    ["2026-05-31T23:59:59.999Z", undefined],
    ["2026-06-01T00:00:00.000Z", "expired"],
  ])("at %s the problem is %s", (time, problem) => {
    expect(applyVoucher(1000, voucher(), new Date(time)).problem).toBe(problem);
  });

  test("needs the minimum value, and exactly the minimum is enough", () => {
    const limited = voucher({ minimum: 2000 });

    expect(applyVoucher(1999, limited, MAY)).toEqual({
      cents: 1999,
      problem: "too_small",
    });
    expect(applyVoucher(2000, limited, MAY)).toEqual({ cents: 1800 });
  });
});
```

The function `voucher()` builds a valid voucher, and each test names only what matters for it. So a reader sees at once why the case is special.

### Step 2: the service

```javascript
// service.js
import { applyVoucher } from "./voucher.js";

export function createVoucherService({ fetch, clock }) {
  return async function redeem(code, cents) {
    const address = `https://api.example.com/vouchers/${encodeURIComponent(code)}`;
    const response = await fetch(address);
    if (response.status === 404) return { cents, problem: "unknown" };
    if (!response.ok) throw new Error(`voucher service: ${response.status}`);
    return applyVoucher(cents, await response.json(), clock());
  };
}
```

`fetch` and the clock come from outside. The test needs no module mock:

```javascript
// service.test.js
import { expect, test, vi } from "vitest";
import { createVoucherService } from "./service.js";

function setUp(body, status = 200) {
  const fetch = vi.fn(async () => Response.json(body, { status }));
  const clock = () => new Date("2026-05-10T09:00:00Z");
  return { fetch, redeem: createVoucherService({ fetch, clock }) };
}

test("reduces the price", async () => {
  const { redeem } = setUp({ percent: 25, lastDay: "2026-05-31" });

  await expect(redeem("SPRING", 2000)).resolves.toEqual({ cents: 1500 });
});

test("encodes the code in the address", async () => {
  const { fetch, redeem } = setUp({}, 404);

  const result = await redeem("A/B 1", 2000);

  expect(result.problem).toBe("unknown");
  expect(fetch).toHaveBeenCalledWith("https://api.example.com/vouchers/A%2FB%201");
});

test("does not hide a failure of the service", async () => {
  const { redeem } = setUp({}, 500);

  await expect(redeem("SPRING", 2000)).rejects.toThrow("voucher service: 500");
});
```

The second test looks pedantic, but it finds a real hole: without encoding, a code such as `../users` would lead to another address. The rule itself is not tested again here. One case proves the connection.

### Step 3: the form

```javascript
// form.js
const TEXTS = {
  unknown: "This code does not exist.",
  expired: "This voucher has expired.",
  too_small: "The order is too small for this voucher.",
};

export function mountVoucherForm(root, cents, redeem) {
  root.innerHTML = `
    <form><label>Voucher <input name="code"></label><button>Redeem</button></form>
    <p role="status"></p>`;
  const [form, status] = [root.querySelector("form"), root.querySelector("p")];
  const button = root.querySelector("button");
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    button.disabled = true;
    try {
      const result = await redeem(form.elements.code.value.trim(), cents);
      const price = `New price: ${(result.cents / 100).toFixed(2)}`;
      status.textContent = result.problem ? TEXTS[result.problem] : price;
    } catch {
      status.textContent = "Please try again later.";
    } finally {
      button.disabled = false;
    }
  });
}
```

```javascript
// form.test.js
// @vitest-environment jsdom
import { expect, test, vi } from "vitest";
import { mountVoucherForm } from "./form.js";

function submit(redeem, code) {
  const root = document.createElement("div");
  document.body.replaceChildren(root);
  mountVoucherForm(root, 2000, redeem);
  root.querySelector("input").value = code;
  root.querySelector("button").click();
  return root;
}
const status = (root) => root.querySelector("[role=status]").textContent;

test("shows the new price and removes spaces from the code", async () => {
  const redeem = vi.fn().mockResolvedValue({ cents: 1500 });
  const root = submit(redeem, " SPRING ");

  await vi.waitFor(() => expect(status(root)).toBe("New price: 15.00"));
  expect(redeem).toHaveBeenCalledWith("SPRING", 2000);
});

test("prevents a second click while it is working", async () => {
  let finish;
  const redeem = vi.fn(() => new Promise((resolve) => (finish = resolve)));
  const root = submit(redeem, "SPRING");

  root.querySelector("button").click();
  expect(redeem).toHaveBeenCalledTimes(1);

  finish({ cents: 2000, problem: "expired" });
  await vi.waitFor(() => expect(status(root)).toBe("This voucher has expired."));
  expect(root.querySelector("button").disabled).toBe(false);
});

test("tells the user about a failure", async () => {
  const root = submit(vi.fn().mockRejectedValue(new Error("500")), "SPRING");

  await vi.waitFor(() => expect(status(root)).toBe("Please try again later."));
});
```

The second test holds the promise in its hand. `finish` ends it at the moment that the test chooses. With this technique you can look at every state in between, such as "is loading", without any pause.

### Step 4: look back

There are many quick tests for the rule, some for the service, and few for the page. Each level checks what only it can check. What is still open: does the real API answer in this form, and does the page work in a real browser? One contract test and one end to end test close these gaps.

Break the code on purpose at five places, for example `now >= end`, no `trim`, no `finally`. Each change should turn at least one test red.

### Why the parts are cut like this

`applyVoucher` gets everything it needs as parameters and returns a value. It has no clock, no network and no page, so its tests are one line each, and you can afford many. The service adds the network, and the form adds the page. Each layer receives the one below it from outside. That is why no test in this project needs `vi.mock`.

Compare this with a version in which the form calls `fetch` and `new Date()` directly. The rule "valid through the last day" could then be tested only with a page, a fake clock and a fake network. People would write one such test and not five.

Also look at the results. A problem such as "expired" is a normal value and not an exception, because the user can do something about it. An exception is reserved for the case in which the service does not work. The tests show this difference clearly, and the form can treat the two in different ways.

### Exercise

New rule: a voucher can have a fixed amount in place of a percentage, `{ amount: 500 }`. An order of 300 cents then costs 0. Which tests do you add first, and at which level?

### Solution

Only at the level of the rule: `amount: 500` on 2000 gives 1500, on 500 gives 0, and on 300 gives 0 and not -200. Also a voucher with neither of both should be refused, so decide what happens then. The service and the form do not know the kind of voucher, so their tests stay as they are. That they need no change is a sign of good separation.

### Key points

- Pass in time and network, and most tests become plain calls.
- Builders with defaults show what matters in each case.
- Test each rule at the lowest level, and only the connection above it.
- A promise that the test controls makes states in between visible.
- Break the code on purpose to see whether the tests notice.

### Questions

Question: How do you test the state "loading" of a form?
Answer: The stand-in for the call returns a promise that the test finishes itself. Before that I check that the button is disabled, and then I resolve the promise and check the result. No pause is needed.

Question: Why not test all voucher rules through the form?
Answer: Each case would need the page, events and waiting, so the tests would be slow, and a failure would not show the place. The rules are tested directly, and the form gets a few tests for its own behavior.

Question: Why does the test check the exact address that fetch received?
Answer: The address is the effect of this function on the outside. It proves that the code is encoded, so that special characters cannot lead to another address. A stand-in that accepts everything would not notice the mistake.

## Interview preparation: Jest and Vitest
Interviewers rarely want a list of matchers. They show a test and ask what is wrong with it, or they give a function and watch how you choose the cases.

### Short answers you should have ready

| Topic | The core of the answer |
|---|---|
| `toBe` and `toEqual` | same value, equal content |
| clear, reset, restore | notes, plus behavior, plus original method |
| `mock` moves to the top | must replace the module before imports |
| fake timers | time moves only by command, async form with promises |
| files and tests | files in parallel, tests of a file in order |
| isolation | own modules for each file, shared within a file |
| jsdom | page without layout |
| snapshot | stored output, short and reviewed |
| coverage | executed, not checked |

### Find the mistakes

A favorite task. Look at this test for a minute before you read on:

```javascript
let users = [];
vi.mock("./db.js", () => ({ load: async () => users }));

test("works", async () => {
  users.push({ name: "Mina", createdAt: new Date() });
  const result = listUsers();
  expect(result).toBeTruthy();
  expect(result).resolves.toEqual([{ name: "Mina", createdAt: new Date() }]);
});
```

1. The name says nothing. Better: "lists the users from the database".
2. `await` is missing in front of the last expectation, so its result is ignored.
3. `result` is a promise, and a promise is always truthy. The third line can never fail.
4. Two calls of `new Date()` can differ by a millisecond, so the test would be flaky if it waited.
5. `users` is shared by all tests of the file and never emptied.
6. The mock returns what was put in. Perhaps the test checks only the mock and not your code.

### What does this print?

```javascript
const order = [];
const test = async (name, body) => {
  order.push(`start ${name}`);
  await body();
  order.push(`end ${name}`);
};

await test("a", () => {
  setTimeout(() => order.push("late check in a"), 0);
});
await test("b", async () => {
  await new Promise((resolve) => setTimeout(resolve, 10));
});
console.log(order.join(", "));
```

Output:
```text
start a, end a, start b, late check in a, end b
```

The check that belongs to test a runs during test b. If it fails, the report names the wrong test, or none. This is the reason behind many riddles in large suites.

### Writing tests on the spot

If you get a function such as `formatDuration(seconds)`, think aloud in this order:

1. **Ask for rules.** What about 0, negative numbers, fractions, more than a day?
2. **Normal case**, one or two.
3. **Borders**: 59, 60, 3599, 3600.
4. **Wrong input**: what should happen?
5. Then write a table with `test.each`.

Say which cases you leave out and why. That shows judgment.

### Questions about your own work

Expect "Tell me about a test that helped you" and "about one that annoyed you". For the first, describe a mistake that a test found before a release, and what would have happened without it. For the second, a flaky or fragile test is a good story if you explain the cause and the repair. Avoid the sentence "we had 90 percent coverage" as proof of quality.

### Words with a precise meaning

A **stub** gives fixed answers. A **mock** also records calls, and the test checks them. A **spy** watches a real function. A **fake** is a simple working version, such as a list in place of a database. In daily speech, and in the names of the tools, all of them are called mocks. In an interview, show that you know the difference, and then use the word that the interviewer uses.

### Exercise

Scenario: a colleague says "We have 1200 tests, all green, and yesterday the payment page was broken for two hours." The tests use mocks for nearly everything. What do you suspect, and what do you propose?

### Solution

The mocks give the answers that the authors expected, so each part is right on its own, and nobody tests whether the parts fit together. Perhaps the payment service changed its answer, or a component passes a parameter in another order. I would look at the cause of yesterday first and write a test that would have found it. Then I add a few tests in which the real modules work together, with only the network replaced, and one end to end test for paying in a test account. For the foreign service, a contract test runs every night. In return, tests that only repeat calls to mocks can go.

### Exercise

Scenario: you join a project without tests. The code of one file has 900 lines, reads the clock, calls `fetch` and changes the page. You must add a discount rule. How do you begin?

### Solution

I do not try to test everything. First I write one or two tests from the outside that hold the present behavior, in jsdom, with a stand-in for `fetch` and a fixed date. They protect me from breaking what exists. Then I take out the calculation of the price into its own function without clock and network, and give it proper tests with a table. The new rule goes in there, test first. The rest of the file stays as it is. With each later change, another piece moves out in the same way.

### Exercise

Scenario: after switching on `restoreMocks: true`, twelve tests fail with "cannot read properties of undefined". What happened, and is the option bad?

### Solution

The tests relied on behavior that was set once at the top of the file or in an earlier test, for example with `spyOn(...).mockReturnValue(...)`. The option removes it before each test. So the tests depended on each other without anybody knowing. The option is good, because it made that visible. I move the preparation into `beforeEach` or into the tests. In between I can switch it off for some files, but with a list of what is still to do.

### Key points

- Look first for a missing `await`, for expectations that cannot fail, and for shared state.
- Say your cases aloud: normal, border, wrong input.
- Many mocks give green tests and little safety.
- In old code, first hold the present behavior, and then take out the logic.

### Questions

Question: How do you decide what to mock?
Answer: I replace what is slow, costs money, cannot be controlled or has effects outside, such as mail, payment, network, time and randomness. My own quick functions stay real, because a mock of them would only repeat my belief.

Question: What makes a good test, in your opinion?
Answer: It has a name that describes behavior, prepares only what matters, calls one thing and checks the result that a user of the code sees. It is quick, runs alone and in any order, and fails if the behavior is wrong and only then.

Question: Would you use Jest or Vitest for a new project?
Answer: For a project with Vite or ES modules I take Vitest, because it shares the build settings and needs no extra transform. For React Native or a project that already has many Jest tests, I stay with Jest. The knowledge is the same for both.

Question: A teammate wants to delete a flaky test. What do you say?
Answer: First we look at why it is flaky, because it may show a real race in the code. If it checks something important, we repair it, for example by waiting for an event and not for a time. If its value is small or another test covers it, deleting is fine and better than ignoring it.
