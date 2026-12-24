---
title: Going further
level: intermediate
---

## Automatic waiting and retrying checks
Web pages change over time, so a test must wait for the right moment. Before a click, Playwright waits until the element is visible, stable, enabled and not covered by something else. Checks on a locator, such as `toBeVisible` or `toHaveText`, try again until they pass or time out. This means you should not need `waitForTimeout`. A fixed pause is too long on a fast day and too short on a slow one. The trap is to read a value first and check it afterwards. `expect(await locator.textContent()).toBe("Paid")` looks only once and fails if the text arrives a moment later.

```typescript
// Looks once: may fail when the page is slow
expect(await page.getByTestId("status").textContent()).toBe("Paid");

// Tries again until it is true or the time limit passes
await expect(page.getByTestId("status")).toHaveText("Paid");
```

### Key points

- A value you read is a snapshot of one moment and never changes, so the check runs once.

### Questions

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

### Key points

- Tests start already signed in, which saves time and avoids repeating the form.

### Questions

Question: What do you gain by saving the signed in state, and when does sharing one account cause trouble?
Answer: Tests start already signed in, which saves time and avoids repeating the form. Sharing an account causes trouble when tests run in parallel and change the same data, so give each worker its own account.
