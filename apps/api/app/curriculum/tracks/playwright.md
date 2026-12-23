---
title: Playwright
group: tools
summary: Test web apps in real browsers with waits, isolation and traces built in.
aliases: Playwright Test, Microsoft Playwright
---

# Basic

## A first browser test
Playwright controls real browser engines: Chromium, Firefox and WebKit. A test opens a page, does what a user would do and checks what the user would see. Each test gets a new browser context, which works like a fresh private window, so cookies and storage from one test do not reach the next. Almost every call takes time and returns a promise, so you must write `await` in front of it. A missing `await` is the classic beginner mistake. The test may end before the check has finished, and the result means nothing. Turn on a lint rule for unhandled promises to catch it.

```typescript
import { test, expect } from "@playwright/test";

test("adds an item to the cart", async ({ page }) => {
  await page.goto("https://shop.example.com/pens");
  await page.getByRole("button", { name: "Add to cart" }).click();
  await expect(page.getByText("1 item in cart")).toBeVisible();
});
```

Question: Why can a Playwright test pass although it is missing an await in front of a check?
Answer: The check returns a promise that finishes later. Without await the test can end before the check has a result, so a failure is not counted against that test.

## Locators that match what users see
A locator describes how to find an element. Prefer what a user can see: `getByRole` with a name, `getByLabel` for form fields and `getByText` for text. These survive changes in styling and page structure, and a button that cannot be found by its role is often a problem for screen readers too. Long CSS or XPath paths break with small layout changes. If nothing visible identifies the element, add a test id and use `getByTestId`. Locators are strict: if an action matches two elements, it fails and does not pick one for you. Do not fix that by taking the first match. Make the locator more exact, for example by searching inside one row.

```typescript
await page.getByLabel("Email").fill("sam@example.com");
await page.getByRole("button", { name: "Sign in" }).click();

const row = page.getByRole("row").filter({ hasText: "Blue pen" });
await row.getByRole("button", { name: "Remove" }).click();
```

Question: Why is finding a button by its role and name better than by a long CSS path?
Answer: The role and name are what the user meets, so they stay the same when layout or styles change. A CSS path depends on the page structure and breaks with small edits that users never notice.

# Intermediate

## Automatic waiting and retrying checks
Web pages change over time, so a test must wait for the right moment. Before a click, Playwright waits until the element is visible, stable, enabled and not covered by something else. Checks on a locator, such as `toBeVisible` or `toHaveText`, try again until they pass or time out. This means you should not need `waitForTimeout`. A fixed pause is too long on a fast day and too short on a slow one. The trap is to read a value first and check it afterwards. `expect(await locator.textContent()).toBe("Paid")` looks only once and fails if the text arrives a moment later.

```typescript
// Looks once: may fail when the page is slow
expect(await page.getByTestId("status").textContent()).toBe("Paid");

// Tries again until it is true or the time limit passes
await expect(page.getByTestId("status")).toHaveText("Paid");
```

Question: What is the difference between checking a value you already read and checking the locator itself?
Answer: A value you read is a snapshot of one moment and never changes, so the check runs once. A check on the locator looks at the page again until it passes or time runs out, which handles content that arrives late.

## Signing in once and reusing the session
If every test signs in through the form, the suite is slow and the sign in page is loaded hundreds of times. Instead, a setup project signs in once and saves cookies and storage to a file, and other tests start with that state through `storageState`. You still keep one or two tests for the sign in form itself. The saved file is a working session, so keep it out of version control. Tests that share one account can also disturb each other when they run at the same time, for example if both change its cart. Then use one account for each worker. Some apps keep the session in places the file does not hold, such as session storage, so check that the saved state really works.

```typescript
import { test as setup, expect } from "@playwright/test";

setup("sign in", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill("tester@example.com");
  await page.getByLabel("Password").fill(process.env.TEST_PASSWORD ?? "");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Welcome")).toBeVisible();
  await page.context().storageState({ path: ".auth/user.json" });
});
```

Question: What do you gain by saving the signed in state, and when does sharing one account cause trouble?
Answer: Tests start already signed in, which saves time and avoids repeating the form. Sharing an account causes trouble when tests run in parallel and change the same data, so give each worker its own account.

# Advanced

## Controlling the network
`page.route` catches requests that match a pattern. You can answer with your own data, change the real response or make it fail. Use this to test what is hard to create for real: an empty list, a server error, a slow answer or a payment provider you must not call. Set the route before the action that causes the request, or the request is gone before you listen. In the same way, begin to wait for a response before you click.

Each faked answer is also a guess about the server. If the real API changes, a test with invented data still passes. Keep a small set of tests that use the real backend, and check the shape of your fake data against the API description. Requests made by a service worker may not reach your route, so block service workers in tests that depend on it.

```typescript
test("shows a message when orders cannot load", async ({ page }) => {
  await page.route("**/api/orders", (route) =>
    route.fulfill({ status: 500, json: { title: "Server error" } }),
  );
  await page.goto("/orders");
  await expect(page.getByRole("alert")).toContainText("Try again");
});
```

Question: What do you gain and what do you risk when a browser test uses faked API answers?
Answer: You can test rare cases such as errors and empty lists quickly and reliably. The risk is that the fake no longer matches the real API, so tests pass while the app is broken, and you need some tests against the real backend.

## Large suites, traces and flaky tests
Test files run in parallel in separate worker processes, and shards split a suite over several machines. This works only if tests do not share data, so let each test create its own records with unique names. A flaky test passes and fails with no change in the code. Retries show which tests are flaky, but they do not repair them, and a real race in your product can hide behind one. Track tests that pass only after a retry and treat them as bugs.

To find the cause of a failure on the build server, record a trace. It holds each action, page snapshots, the console and network calls, so you can step through the failure on your own computer. Recording on the first retry keeps the cost low. Common causes are shared data, a fixed pause, animations and a click before the page's scripts are ready to react.

```typescript
import { defineConfig } from "@playwright/test";

export default defineConfig({
  fullyParallel: true,
  retries: process.env.CI ? 2 : 0,
  forbidOnly: Boolean(process.env.CI),
  use: {
    baseURL: "http://localhost:3000",
    trace: "on-first-retry",
  },
});
```

Question: A test fails often on the build server but passes after a retry. Why is it wrong to be satisfied with the retry?
Answer: The failure can come from a real race in the product or from shared test data, and the retry only hides it. Use the trace from the failed run to find the cause, and keep a list of tests that need retries.
