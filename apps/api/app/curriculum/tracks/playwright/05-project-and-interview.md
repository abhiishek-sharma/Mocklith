---
title: Project and interview preparation
level: advanced
---

## Project: a suite that finds real bugs
You now write a complete suite for the task list from the first lesson. The application looks finished, and all tests so far were green. Still, there are two bugs in it that users would meet. A well planned suite finds them.

### Step 1: a plan

Ask what must never go wrong, and what usually goes wrong with forms on the web.

| Risk | Test |
|---|---|
| Users cannot add or delete | the main journey, once |
| Data is lost | the task is still there after loading again |
| Wrong input | an empty title is refused, nothing is saved |
| The server or the network fails | a message appears, and the typed text is not lost |
| Impatient users | pressing Enter twice creates one task |
| People without a mouse | the journey with the keyboard only |

The last three rows are missing in most suites. They are also where the bugs are.

### Step 2: the files

```text
playwright.config.ts
server.mjs, index.html
tests/
  fixtures.ts        tasks, pageErrors
  task-page.ts
  journey.spec.ts
  problems.spec.ts
```

`fixtures.ts` and `task-page.ts` come from the lesson about page objects. In the configuration, set `baseURL`, `webServer`, `fullyParallel` and a trace for failures.

### Step 3: the journey

```typescript
// tests/journey.spec.ts
import { expect, test } from "./fixtures";

test("adds, keeps and deletes tasks", async ({ tasks, page }) => {
  await tasks.add("Buy milk");
  await expect(tasks.items).toHaveText([/Buy milk/]);
  await tasks.add("Call Ana");
  await expect(tasks.items).toHaveText([/Buy milk/, /Call Ana/]);

  await page.reload();
  await expect(tasks.items).toHaveCount(2);

  await tasks.remove("Buy milk");
  await expect(tasks.items).toHaveText([/Call Ana/]);
});

test("works with the keyboard only", async ({ tasks, page }) => {
  await page.keyboard.press("Tab");
  await page.keyboard.type("Buy milk");
  await page.keyboard.press("Enter");
  await expect(tasks.items).toHaveCount(1);

  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(tasks.items).toHaveCount(0);
});
```

Both are green. The reload in the first test proves that the server has the data, and not only the page.

### Step 4: the problems

```typescript
// tests/problems.spec.ts
import { expect, test } from "./fixtures";

test("keeps the text when the network fails", async ({ tasks, page }) => {
  await page.route("**/tasks", (route) =>
    route.request().method() === "POST" ? route.abort() : route.fallback(),
  );

  await tasks.add("Buy milk");

  await expect(tasks.alert).toHaveText("Saving failed. Please try again");
  await expect(page.getByLabel("New task")).toHaveValue("Buy milk");
});

test("an impatient user gets one task", async ({ tasks, page }) => {
  await page.route("**/tasks", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 200));
    await route.fallback();
  });
  await page.getByLabel("New task").fill("Buy milk");

  await page.getByLabel("New task").press("Enter");
  await page.getByLabel("New task").press("Enter");

  await expect(tasks.items).not.toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("status")).toHaveText("1 open");
});
```

Both fail. In the first, no message appears. The fixture `pageErrors` reports the reason: `Failed to fetch`. The page did not catch the exception, and the user would press the button and see nothing. In the second, the status says `2 open`. While the first answer is on its way, the text still stands in the field, and a second Enter sends it again. Against the quick local server, this fault would hardly ever appear. The delay of 200 milliseconds makes it visible every time.

### Step 5: repair the page

```javascript
find("form").onsubmit = async (event) => {
  event.preventDefault();
  const button = find("form button");
  if (button.disabled) return;
  button.disabled = true;
  const field = event.target.elements.task;
  const body = JSON.stringify({ title: field.value });
  let problem = "";
  try {
    const answer = await fetch(api, { method: "POST", body });
    if (answer.ok) field.value = "";
    else problem = (await answer.json()).error;
  } catch {
    problem = "Saving failed. Please try again";
  }
  find("[role=alert]").textContent = problem;
  button.disabled = false;
  if (!problem) load();
};
```

The button is locked while a request is running, and the network error becomes a message. Now all tests are green. The server should be protected as well, since a request can also arrive twice when the network repeats it. For a list of tasks that does not matter much. For payments it does.

### Step 6: does the suite notice changes?

Break the page on purpose. Drop `load()` at the end, and three tests turn red. Leave out `button.disabled = false`, and the journey fails, because it wants to add a second task. Now remove `field.value = ""`, so that the old text stays in the field after saving. **All tests stay green**, because `fill` replaces the old text. Users would notice at once. So add one line to the journey after the first task, and the gap is closed:

```typescript
await expect(page.getByLabel("New task")).toHaveValue("");
```

### Exercise

A user deletes a task while the network is gone. What happens in the page, and what test do you write?

### Solution

`fetch` raises an exception in the click handler of "Delete". Nobody catches it, nothing changes on the screen, and the user presses again. The test: create a task, abort requests with the method `DELETE`, click, expect a message, and expect the task to be still in the list. It fails first, and then you repair the handler in the same way as the form. When the same repair is needed for the second time, move it into a function that all requests use.

### Key points

- Plan from risks: network failure, impatience and keyboard use belong to it.
- A delay or an aborted request in `page.route` makes hidden faults visible every time.
- An automatic fixture for page errors shows faults that no locator sees.
- Break the page on purpose to test the suite.

### Questions

Question: How do you test that a double click does not create two orders?
Answer: I delay the request in a route handler, so that the first one is still open, and then trigger the action twice. After loading again, I check that there is exactly one order. The page should lock the button, and the server should recognize the repeated request by a unique key.

Question: Which tests are missing in most browser suites?
Answer: Failures of the network, slow answers, repeated actions, use with the keyboard only, and loading the page again after a change. These situations happen to users all the time, and with route handlers they can be tested reliably.

Question: Why check a result after reloading the page?
Answer: Without a reload I may only see what the page itself has drawn. After the reload the data comes from the server, so I know that it was really saved.

## Interview preparation for Playwright
Interviews on Playwright often come together with a small task: "Here is a page, write a test." The questions show whether you understand **why** the tool works as it does. Most candidates know the commands. Fewer can explain waiting, isolation and the limits of mocks.

### Core ideas in one sentence each

- A **locator** is a description that is resolved again at each action.
- **Actionability**: before an action, Playwright waits until the element is visible, stable, enabled and not covered.
- **Web first assertions** check a locator again until it fits.
- A **context** isolates cookies and storage for each test.
- A **fixture** prepares something and cleans it up.
- A **project** is a set of settings with which the tests run.
- A **trace** records a run completely.

### Find the fault

```typescript
// 1
await page.goto("/orders");
expect(await page.locator(".row").count()).toBe(3);

// 2
page.getByRole("button", { name: "Pay" }).click();
await expect(page.getByText("Thank you")).toBeVisible();

// 3
await page.locator("button").first().click();

// 4
await page.getByRole("button", { name: "Save" }).click();
const answer = await page.waitForResponse("**/api/save");

// 5
let user: User;
test("creates a user", async () => { user = await create(); });
test("shows the user", async ({ page }) => {
  await page.goto(`/users/${user.id}`);
});
```

1. `count()` does not wait. Write `await expect(page.locator(".row")).toHaveCount(3)`.
2. The `await` before the click is missing. An error in it belongs to no step, and the order is not certain.
3. The first button is decided by chance. Use role and name.
4. The waiting begins too late. The answer may already have arrived. Create the promise before the click.
5. The second test depends on the first. It fails alone, and with `fullyParallel` both run in different processes. Create the user in a fixture.

### A live task

"Test the search of this page." Say aloud what you do:

1. Ask what the search should do, and look at the page: role of the field, how results appear, what happens with no result.
2. Write the main case with `getByRole` and a check that waits.
3. Add "no results" and an input with special characters.
4. Say what you would test **elsewhere**, for example the order of the results in the API.
5. Run it several times with `--repeat-each=5`, and say why.

Checking the stability by yourself at the end impresses more than a fifth test case.

### A scenario

"Our suite has 400 tests, needs 35 minutes, and 20 tests are flaky. You have two weeks." A good answer has an order. In the first days, look at the numbers: which tests are flaky, and which causes repeat? Turn on traces for failures. Usually a few reasons explain most of it, such as shared accounts, values read too early or a slow development server. Repair these reasons, not single tests. Move what cannot be repaired quickly out of the blocking run, with a name and a date. Then the time: one login per role, data through the API, a built application, shards. Finally go through the list of tests and move cases of rules to lower levels. Name what you would show after two weeks: the number of flaky tests per week and the time of a run.

### Exercise

Answer in three sentences: "Why did you choose Playwright and not Cypress or Selenium?" Imagine a team with a web application in TypeScript that must also run in Safari.

### Solution

"The team writes TypeScript, so everybody can read and change the tests, and WebKit gives us an early sign of problems in Safari on every change. Waiting, parallel runs and traces are built in, so we write less code for stability, and tests with two users or several tabs are simple. Before a release we also check the most important journeys in a real Safari, since WebKit is close to it but not the same." The answer names reasons from the situation and admits a limit. That sounds more credible than a list of advantages.

### Key points

- Explain waiting, isolation and locators in your own words.
- Know the five classic faults: `count()`, missing `await`, `first()`, waiting too late, dependent tests.
- In a live task, ask first and check the stability at the end.
- Give reasons for a tool from the situation, and name its limits.

### Questions

Question: How does Playwright avoid flaky tests, and where does its help end?
Answer: Actions wait until an element is ready, checks on locators repeat, and every test has its own context. It cannot help with shared data on the server, dependent tests, values that are read once, or real races in the product. Those must be solved in the tests or in the application.

Question: How would you test a chat between two people?
Answer: I create two contexts with different signed in states in one test, so there are two pages. One sends a message with a unique text, and the other waits until it appears. Then I test the opposite direction and what happens after a short loss of the network, with setOffline.

Question: Which tests should not be written with Playwright?
Answer: Rules with many cases, calculations and checks of input belong in unit tests, since these are faster and more exact. Load tests need another tool, because a browser for each user is far too expensive. I use browser tests for the main journeys and for what only a browser can show.

Question: A test sometimes finds an old price, because the page shows a cached value first and then the new one. Is the test flaky?
Answer: With a check on the locator the test waits until the new price appears, so it is stable. But I would ask whether it is right that users see an old price for a moment. If not, it is a fault of the product, and I would write a test that holds back the answer and checks what is shown until then.

Question: How do you review a pull request with new browser tests?
Answer: I check whether the test belongs at this level, whether it creates its own data, and whether locators describe what users see. I look for fixed pauses, first(), force and values that are read before they are compared. Then I ask whether the test has been seen to fail, and I run it several times.
