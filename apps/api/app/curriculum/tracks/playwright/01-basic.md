---
title: The basics
level: basic
---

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

### Key points

- The check returns a promise that finishes later.

### Questions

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

### Key points

- The role and name are what the user meets, so they stay the same when layout or styles change.

### Questions

Question: Why is finding a button by its role and name better than by a long CSS path?
Answer: The role and name are what the user meets, so they stay the same when layout or styles change. A CSS path depends on the page structure and breaks with small edits that users never notice.
