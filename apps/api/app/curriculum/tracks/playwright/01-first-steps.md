---
title: First steps
level: basic
---

## Your first Playwright test
You want to know whether a person can use your web application: open the page, type something, press a button, see the result. **Playwright Test** is a tool for exactly this. It starts a real browser, does what a user would do, and checks what the user would see. It brings everything with it: the browsers, a test runner, checks, reports and tools for searching mistakes.

### Installing

You need Node.js. Create a project with the assistant:

```bash
npm init playwright@latest
```

It asks for the language (choose TypeScript), the folder for the tests (`tests`), and whether to install the browsers. The browsers are **Chromium**, the base of Chrome and Edge, **Firefox** and **WebKit**, the engine of Safari. Playwright uses its own copies, whose versions fit the library. After an update of the package, run `npx playwright install` to get the matching browsers.

### An application to practice on

All examples in this course use a small task list. Put these two files into the project folder. First the server, `server.mjs`:

```javascript
import { readFileSync } from "node:fs";
import { createServer } from "node:http";

const lists = new Map();
let nextId = 1;

createServer(async (request, response) => {
  const reply = (status, body) => {
    response.writeHead(status, { "content-type": "application/json" });
    response.end(JSON.stringify(body));
  };
  const path = request.url.split("?")[0].split("/");
  if (path[1] === "") {
    response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    return response.end(readFileSync("index.html"));
  }
  if (path[1] !== "api") return reply(404, { error: "not found" });
  const name = path[3];
  const tasks = lists.get(name) ?? [];
  if (request.method === "POST") {
    let text = "";
    for await (const part of request) text += part;
    const title = JSON.parse(text).title?.trim();
    if (!title) return reply(422, { error: "Please enter a title" });
    const task = { id: nextId++, title };
    lists.set(name, [...tasks, task]);
    return reply(201, task);
  }
  if (request.method === "DELETE") {
    lists.set(name, tasks.filter((task) => task.id !== Number(path[5])));
    return reply(200, {});
  }
  reply(200, tasks);
}).listen(3000);
```

It keeps tasks in memory, one set for each list name. And the page, `index.html`:

```html
<!doctype html>
<html lang="en">
  <title>Tasks</title>
  <h1>Tasks</h1>
  <form>
    <label>New task <input name="task"></label>
    <button>Add</button>
  </form>
  <p role="alert"></p>
  <ul aria-label="Open tasks"></ul>
  <p role="status">Loading</p>
  <script type="module">
    const list = new URLSearchParams(location.search).get("list") ?? "home";
    const api = `/api/lists/${list}/tasks`;
    const find = (selector) => document.querySelector(selector);
    const row = (task) => {
      const item = document.createElement("li");
      item.innerHTML = "<span></span> <button>Delete</button>";
      item.querySelector("span").textContent = task.title;
      item.querySelector("button").onclick = async () => {
        await fetch(`${api}/${task.id}`, { method: "DELETE" });
        load();
      };
      return item;
    };
    async function load() {
      const answer = await fetch(api);
      if (!answer.ok) {
        find("[role=alert]").textContent = "Tasks could not be loaded";
        return;
      }
      const tasks = await answer.json();
      find("ul").replaceChildren(...tasks.map(row));
      find("[role=status]").textContent = `${tasks.length} open`;
    }
    find("form").onsubmit = async (event) => {
      event.preventDefault();
      const field = event.target.elements.task;
      const body = JSON.stringify({ title: field.value });
      const answer = await fetch(api, { method: "POST", body });
      const problem = answer.ok ? "" : (await answer.json()).error;
      find("[role=alert]").textContent = problem;
      if (answer.ok) field.value = "";
      load();
    };
    load();
  </script>
</html>
```

`node server.mjs` starts it, and `http://localhost:3000` shows it. You do not have to understand every line. The page loads its tasks from the server, and the address `/?list=work` opens a separate list with this name. That will be useful.

### The first test

```typescript
// tests/tasks.spec.ts
import { test, expect } from "@playwright/test";

test("adds a task", async ({ page }) => {
  await page.goto(`http://localhost:3000/?list=first-${Date.now()}`);
  await page.getByLabel("New task").fill("Buy milk");
  await page.getByRole("button", { name: "Add" }).click();
  await expect(page.getByText("Buy milk")).toBeVisible();
});
```

Start the server in one terminal and the test in another with `npx playwright test`. Line by line:

- `test` takes a name and a function. The runner calls the function and gives it a new `page`, which is a tab in a fresh browser.
- `goto` opens the address. The name of the list contains the present time, so every run begins with an empty list. The server keeps old tasks until you stop it.
- `getByLabel` finds the field that belongs to the label, and `fill` writes into it.
- `getByRole` finds the button with the name "Add".
- `expect` checks that the text appears, and waits for it if necessary.

### Every step needs await

Each of these calls takes time and returns a **promise**, an object that stands for a result which comes later. `await` waits for it. If you forget it in front of `expect`, the test may end before the check has a result, and it can be green although the text never appears. If you forget it before a click, the next step begins too early. Turn on the lint rule `@typescript-eslint/no-floating-promises`, which finds every promise that nobody waits for.

### Useful commands

| Command | Effect |
|---|---|
| `npx playwright test` | all tests, without a visible browser |
| `npx playwright test --headed` | with a visible browser |
| `npx playwright test --ui` | a window with all tests, steps and pictures |
| `npx playwright test tasks.spec.ts:3` | the test at this line |
| `npx playwright test -g "adds"` | tests whose name matches |
| `npx playwright test --project=firefox` | only this browser |
| `npx playwright show-report` | the HTML report of the last run |

Begin with `--ui`. You see each step with the page as it looked at that moment.

### Exercise

Write a second test: open the list `empty`, and check that the status says `0 open` and that no list item is there.

### Solution

```typescript
// tests/empty.spec.ts
import { test, expect } from "@playwright/test";

test("a new list is empty", async ({ page }) => {
  await page.goto("http://localhost:3000/?list=empty");
  await expect(page.getByRole("status")).toHaveText("0 open");
  await expect(page.getByRole("listitem")).toHaveCount(0);
});
```

The order matters. At first the page says "Loading" and has no items either. If you checked only for zero items, the test would pass before the data had arrived, whatever is in the list. The status proves that loading is finished.

### Key points

- Playwright Test contains browsers, runner, checks and reports in one package.
- Every test gets its own fresh page.
- Write `await` in front of each action and each check on a page.
- `--ui` shows every step, and `show-report` opens the last report.

### Questions

Question: What is Playwright, and what does it contain?
Answer: It is a tool for automating and testing web applications in Chromium, Firefox and WebKit. The package Playwright Test includes a runner with parallel workers, checks that wait, fixtures, reports and a trace viewer. There are also versions for Python, Java and .NET.

Question: Why can a Playwright test pass although an await is missing in front of a check?
Answer: The check returns a promise that finishes later. Without await the test can end before the result is known, so a failure is not counted for this test. A lint rule for unhandled promises finds such places.

Question: Why does Playwright install its own browsers?
Answer: Each version of the library is built and tested with certain browser versions. So the results are the same on every computer and do not change when somebody updates the browser. For WebKit there is no other way outside of macOS. It can also use an installed Chrome or Edge if I set the channel.

## Locators that match what users see
Nearly every line of a test begins with finding something. A **locator** describes how to find an element. The better this description fits what a user sees, the longer your test lives.

### The recommended locators

| Locator | Finds |
|---|---|
| `getByRole("button", { name: "Add" })` | by role and name |
| `getByLabel("New task")` | a field by its label |
| `getByPlaceholder("Search")` | a field by its placeholder |
| `getByText("Buy milk")` | by visible text |
| `getByAltText("Logo")` | a picture by its text |
| `getByTitle("Close")` | by the title attribute |
| `getByTestId("total")` | by the attribute `data-testid` |

`getByRole` should be your first choice. A **role** says what an element is: `button`, `link`, `textbox`, `checkbox`, `heading`, `listitem`, `row`, `dialog`, `alert`. Most HTML tags have a role by nature, for example `<a href>` is a link and `<li>` a list item. The **name** is what a screen reader would say: the text of the button or the label of the field. So these locators survive a new design. And if your test cannot find a button by its role, a blind user probably cannot either. The test then shows you a real problem.

Texts are compared without regard to capitals, and a part is enough. `{ name: "Add" }` also matches "Add all". Use `exact: true` for the whole text, or a regular expression such as `/^add$/i`.

If nothing visible identifies an element, add `data-testid` to it. As a last resort there is `page.locator("css or xpath")`. Long paths such as `div > div:nth-child(3) > button` break with each change of the layout.

### Lazy and strict

A locator is only a **description**. `const add = page.getByRole("button", { name: "Add" })` searches nothing. The search happens at each action, always in the present page. So a locator does not become outdated when a script draws the page again. You can create it once and use it many times.

Locators are also **strict**. If an action finds two elements, it fails and does not guess:

```text
Error: locator.click: Error: strict mode violation:
getByRole('button', { name: 'Delete' }) resolved to 2 elements:
    1) <button>Delete</button> aka getByRole('listitem')
       .filter({ hasText: 'Buy milk Delete' }).getByRole('button')
    2) <button>Delete</button> aka getByRole('listitem')
       .filter({ hasText: 'Call Ana Delete' }).getByRole('button')
```

The message even suggests better locators. Do not repair this with `.first()`. That says "any of them", and tomorrow it is another one. Make the description exact.

### Narrowing down

Search inside of something, and filter by content:

```typescript
// tests/delete.spec.ts
import { test, expect } from "@playwright/test";

test("deletes only the chosen task", async ({ page }) => {
  await page.goto(`http://localhost:3000/?list=${Date.now()}`);
  const list = page.getByRole("list", { name: "Open tasks" });
  const items = list.getByRole("listitem");

  for (const title of ["Buy milk", "Call Ana"]) {
    await page.getByLabel("New task").fill(title);
    await page.getByRole("button", { name: "Add" }).click();
    await expect(items.filter({ hasText: title })).toBeVisible();
  }

  const milk = items.filter({ hasText: "Buy milk" });
  await milk.getByRole("button", { name: "Delete" }).click();

  await expect(items).toHaveCount(1);
  await expect(items).toContainText("Call Ana");
});
```

This is how a person describes it: in the list, the entry with "Buy milk", its Delete button. More ways to combine:

- `filter({ has: page.getByRole("img") })`: contains such an element. `hasNot` and `hasNotText` are the opposite.
- `a.or(b)`: one or the other, for example a dialog that appears only sometimes.
- `a.and(b)`: both at once.
- `nth(2)`, `first()`, `last()`: by position. Use them only if the position is what you mean, as in "the first result".

### Many elements

`await items.count()` and `await items.allTextContents()` read at once and do **not** wait. If the list is still loading, you get zero. First check with something that waits, such as `await expect(items).toHaveCount(2)`.

### Finding a locator

In UI mode there is a button "Pick locator". Click on an element, and it suggests one. In the editor extension it works in the same way. Read the suggestion before you use it, since it does not know what you mean.

### Exercise

A page shows a table of invoices. Each row has a number, a customer and a link "Download". Write the locator for the download link of invoice 1042. Why is `getByText("Download").nth(3)` worse?

### Solution

```typescript
const invoice = page.getByRole("row").filter({ hasText: "1042" });
await invoice.getByRole("link", { name: "Download" }).click();
```

The position depends on the sorting and on which other invoices exist. With another test or a new filter, the fourth link belongs to somebody else, and the test downloads the wrong invoice without any error. If the number could also be part of an amount, search for the cell: `filter({ has: page.getByRole("cell", { name: "1042", exact: true }) })`.

### Key points

- Prefer `getByRole` with a name and `getByLabel`, because they describe what users see.
- A locator is a description that is searched anew at every action.
- An action on two matches fails, and the right answer is a more exact locator.
- Find the row first by its content, then the button in it.
- `count()` and `allTextContents()` do not wait.

### Questions

Question: Why is finding a button by its role and name better than by a long CSS path?
Answer: The role and name are what the user meets, so they stay the same when layout or styles change. A CSS path depends on the structure of the page and breaks with small edits. If the role is missing, it also shows an accessibility problem.

Question: What does strict mode mean for locators?
Answer: If an action such as click matches more than one element, Playwright raises an error instead of choosing one. This prevents a test from clicking the wrong thing without notice. I solve it with a more exact locator, for example by filtering the row, not with first().

Question: What is the difference between a locator and an element in Selenium?
Answer: An element in Selenium is a reference to one node and becomes stale when the page replaces it. A locator is a description that is resolved again for each action. So it still works after the page was drawn again.

Question: When do you use a test ID?
Answer: When no role, label or text identifies the element in a stable way, for example a number in a diagram or texts that change often or exist in many languages. It is stable, but it says nothing about whether users can find the element, so it is not my first choice.

## Forms, keyboard and files
Users type, choose from lists, tick boxes, press keys and upload pictures. Playwright has one method for each of these. All of them wait until the element is ready, so you need no pauses in between.

### The actions

| Method | Use |
|---|---|
| `fill("text")` | sets the content of a field, replacing the old one |
| `pressSequentially("text")` | types key by key |
| `press("Enter")` | one key or a combination, such as `"Control+A"` |
| `click()`, `dblclick()` | also `click({ button: "right" })` |
| `check()`, `uncheck()`, `setChecked(true)` | check boxes and radio buttons |
| `selectOption("de")` | a real `<select>`, by value or label |
| `hover()` | moves the mouse over it |
| `setInputFiles("photo.png")` | upload |
| `dragTo(other)` | drag and drop |
| `clear()`, `focus()`, `blur()` | empty, set and remove the focus |

```typescript
// tests/form.spec.ts
import { test, expect } from "@playwright/test";

const form = `
  <label>Name <input id="name"></label>
  <label>Country
    <select><option value="de">Germany<option value="in">India</select></label>
  <label><input type="checkbox"> Newsletter</label>
  <label>Photo <input type="file"></label>
  <p id="keys"></p>
  <script>document.onkeydown = (e) => keys.textContent += e.key + " "</script>`;

test("fills in a form", async ({ page }) => {
  await page.setContent(form);

  await page.getByLabel("Name").fill("Ana");
  await page.getByLabel("Country").selectOption({ label: "India" });
  await page.getByLabel("Newsletter").check();
  await page.getByLabel("Photo").setInputFiles({
    name: "me.png",
    mimeType: "image/png",
    buffer: Buffer.from("not a real picture"),
  });
  await page.getByLabel("Name").press("Tab");

  await expect(page.getByLabel("Name")).toHaveValue("Ana");
  await expect(page.getByLabel("Country")).toHaveValue("in");
  await expect(page.getByLabel("Newsletter")).toBeChecked();
  await expect(page.locator("#keys")).toHaveText("Tab");
});
```

`page.setContent` shows a piece of HTML without any server. This is handy for trying something. The file is created in memory here. With a path, `setInputFiles("tests/data/me.png")` takes a real file, and an array gives several.

The last check reveals something: only `Tab` was recorded. `fill` sets the text **in one step** and does not press keys. For nearly all pages that is right, and it is fast. If a page reacts to each key, such as a search with suggestions, use `pressSequentially`.

`check()` makes sure that the box is ticked, and does nothing if it already is. `click()` would turn it off in that case.

### What happens before an action

Before a click, Playwright checks that the element

1. is **visible**,
2. is **stable**, so it is not moving in an animation,
3. **receives events** at the place of the click, so nothing covers it,
4. is **enabled**.

For `fill` it must be visible, enabled and editable. If a point is not fulfilled, Playwright waits and tries again until the time limit. If it fails, the call log says which point was missing, for example `<div class="overlay"> intercepts pointer events`. Read this log. It is often the complete answer.

`click({ force: true })` skips the checks. Then the test clicks where a user cannot. It is almost always the wrong solution. If a banner is in the way, close the banner.

### Banners that appear at random

A cookie banner sometimes comes and sometimes not. `page.addLocatorHandler` registers a function that runs whenever the banner is in the way of an action:

```typescript
const banner = page.getByRole("dialog", { name: "Cookies" });
await page.addLocatorHandler(banner, async () => {
  await banner.getByRole("button", { name: "Reject all" }).click();
});
```

It is even better to prevent the banner in tests by setting its cookie before the page opens.

### Exercise

A search field shows suggestions while typing. Write the steps: type `pen`, wait for the suggestion "pencil", choose it with the keyboard and check that the field contains `pencil`.

### Solution

```typescript
const search = page.getByRole("combobox", { name: "Search" });
await search.pressSequentially("pen");
await expect(page.getByRole("option", { name: "pencil" })).toBeVisible();
await search.press("ArrowDown");
await search.press("Enter");
await expect(search).toHaveValue("pencil");
```

`pressSequentially` creates the key events that the page needs. The check for the option also serves as the wait. Without it, `ArrowDown` could come before the suggestions. If there are several options, press the arrow until the right one is active, or click on it.

### Key points

- `fill` sets a text at once, and `pressSequentially` sends each key.
- `check` and `uncheck` lead to a state, while `click` changes it.
- Before a click, the element must be visible, stable, uncovered and enabled.
- Avoid `force: true`, because it hides what a user would run into.

### Questions

Question: What is the difference between fill and pressSequentially?
Answer: fill focuses the field and sets its whole content in one step, which triggers an input event but no key events. pressSequentially sends a key down and up for every character. I use fill by default and the other only when the page reacts to single keys.

Question: Which checks does Playwright make before a click?
Answer: The element must be visible, stable, enabled and must receive the click at that point, so nothing covers it. Playwright repeats the checks until they pass or the time limit is reached. The call log then names the missing condition.

Question: A click fails because another element intercepts pointer events. What do you do?
Answer: I look at the call log or the trace to see which element is in the way, such as a banner or a loading layer. I close it or wait until it is gone. force: true would let the test pass although users cannot click there.

Question: How do you upload a file in a test?
Answer: With setInputFiles on the file input, with a path or with a name, type and content from memory. The dialog of the operating system is not needed. If the page opens the dialog only through a button, I wait for the filechooser event and set the files there.

## Checks that wait
A page changes over time. If a test looks once, it may look too early. This is the main reason for unreliable browser tests in other tools. Playwright solves it with checks that look again until the result is right or the time is over.

### Two kinds of expect

```typescript
// tests/status.spec.ts
import { test, expect } from "@playwright/test";

test("status changes later", async ({ page }) => {
  await page.setContent(`<p role="status">Pending</p>
    <script>setTimeout(() => {
      document.querySelector("p").textContent = "Paid";
    }, 300)</script>`);
  const status = page.getByRole("status");

  const early = await status.textContent();
  expect(early).toBe("Pending");

  await expect(status).toHaveText("Paid");
});
```

`expect(value)` with a normal value checks **once**, at once. `await expect(locator)` checks the page **again and again**, for up to five seconds by default. You recognize the second kind by the `await`.

The classic mistake is `expect(await status.textContent()).toBe("Paid")`. It reads the text at one moment, and this moment is usually too early. Give the locator to `expect`, not the value.

### Important checks

| On a locator | Passes when |
|---|---|
| `toBeVisible()`, `toBeHidden()` | it is shown, or hidden or absent |
| `toHaveText("Paid")` | the whole text is equal, extra spaces ignored |
| `toContainText("Pa")` | it contains the text |
| `toHaveValue("Ana")` | a field has this content |
| `toBeEnabled()`, `toBeDisabled()`, `toBeChecked()` | the state fits |
| `toHaveCount(3)` | there are exactly three |
| `toHaveAttribute("href", /help/)` | the attribute fits |
| `toBeFocused()` | it has the focus |

| On the page | Passes when |
|---|---|
| `toHaveURL(/orders/)` | the address fits |
| `toHaveTitle("Tasks")` | the title fits |

`toHaveText` accepts a list. This checks number, order and content at once:

```typescript
await expect(page.getByRole("listitem")).toHaveText([/Buy milk/, /Call Ana/]);
```

### Absence

`not.toBeVisible()` is true as soon as the element is missing. Directly after a click this may be the case only because the error has not appeared **yet**. So first wait for a sign that the action is complete, such as a success message, and then check that no error is there.

### Reading a failure

```text
Error: expect(locator).toHaveText(expected) failed

Locator:  getByRole('status')
Expected: "2 open"
Received: "0 open"
Timeout:  5000ms

Call log:
  - Expect "toHaveText" getByRole('status') with timeout 5000ms
  - waiting for getByRole('status')
    14 × locator resolved to <p role="status">0 open</p>
       - unexpected value "0 open"
```

The element was found 14 times, always with the wrong text. So the locator is right and the value never came. If the log says only "waiting for getByRole(...)", the element was never found. These are two different searches, and the log tells you which one you need.

### Things that are not on the page

Sometimes you wait for something else, for example an entry that a server creates in the background. `expect.poll` repeats a function until its result fits, and `toPass` repeats a whole block:

```typescript
await expect
  .poll(async () => (await page.request.get("/api/lists/a/tasks")).status())
  .toBe(200);

await expect(async () => {
  await page.reload();
  await expect(page.getByText("Report ready")).toBeVisible({ timeout: 1000 });
}).toPass({ timeout: 15_000 });
```

Put only things into `toPass` that may be repeated without harm. Loading a page again is fine. Sending an order is not.

### Time limits

A test may take 30 seconds in total, and a check that waits takes 5. You can change both in the configuration, or for one check: `toBeVisible({ timeout: 15_000 })`. Raise a limit only where a longer time is normal, such as for a report that takes ten seconds. `page.waitForTimeout(3000)` is a fixed pause. It is good for looking at something while you write a test, and it has no place in a finished one.

By default a failed check ends the test. `expect.soft(...)` notes the failure and goes on, so you see all wrong fields of a form in one run.

### Exercise

Find the two mistakes and repair them.

```typescript
await page.getByRole("button", { name: "Save" }).click();
await page.waitForTimeout(2000);
expect(await page.getByRole("alert").isVisible()).toBe(false);
```

### Solution

The pause is too long or too short, and `isVisible()` looks only once. If the error arrives after 2.5 seconds, the test passes. Wait for the sign of success, and then check for the error:

```typescript
await page.getByRole("button", { name: "Save" }).click();
await expect(page.getByText("Saved")).toBeVisible();
await expect(page.getByRole("alert")).toBeHidden();
```

If saving goes wrong, the second line fails, and the screenshot shows the error message.

### Key points

- `await expect(locator)` looks again until it fits, and `expect(value)` looks once.
- Never read a value first and compare it afterward if it can still change.
- Before you check that something is absent, wait for the end of the action.
- The call log shows whether the element was missing or had the wrong content.

### Questions

Question: What is the difference between checking a value you already read and checking the locator itself?
Answer: A value that I read is a snapshot of one moment and never changes, so the check runs once. A check on the locator reads the page again until it passes or the time limit is reached. This handles content that arrives late, without any pauses.

Question: Why is waitForTimeout a bad idea in tests?
Answer: A fixed pause is too long on a fast machine and too short on a slow one, so the suite becomes slow and still unstable. Actions and checks in Playwright wait by themselves for the right condition. I use the pause only while trying something out.

Question: How do you check that a save operation shows no error?
Answer: I wait for the positive sign first, for example the text "Saved" or a new address. Only then do I check that the alert is hidden. Checking for absence immediately would pass even if the error came a moment later.

Question: What is a soft assertion?
Answer: expect.soft records a failure but lets the test continue, and the test is marked as failed at the end. It helps to see several independent problems in one run, such as many fields of a page. For conditions that later steps depend on, I use a normal check.
