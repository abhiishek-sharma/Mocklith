---
title: In depth
level: advanced
---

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

### Key points

- You can test rare cases such as errors and empty lists quickly and reliably.

### Questions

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

### Key points

- The failure can come from a real race in the product or from shared test data, and the retry only hides it.

### Questions

Question: A test fails often on the build server but passes after a retry. Why is it wrong to be satisfied with the retry?
Answer: The failure can come from a real race in the product or from shared test data, and the retry only hides it. Use the trace from the failed run to find the cause, and keep a list of tests that need retries.
