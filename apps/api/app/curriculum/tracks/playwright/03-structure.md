---
title: Structure and data
level: intermediate
---

## Page objects and your own fixtures
Ten tests add tasks. Each contains the same three lines with the same locators. When the button gets a new name, you change ten places. Two tools put an end to this. A **page object** collects locators and actions of one page. A **fixture** gives a test what it needs, ready for use.

### A page object

```typescript
// tests/task-page.ts
import { expect, type Locator, type Page } from "@playwright/test";

export class TaskPage {
  readonly items: Locator;
  readonly alert: Locator;
  private readonly field: Locator;

  constructor(readonly page: Page) {
    this.items = page
      .getByRole("list", { name: "Open tasks" })
      .getByRole("listitem");
    this.alert = page.getByRole("alert");
    this.field = page.getByLabel("New task");
  }

  async open(list: string) {
    await this.page.goto(`http://localhost:3000/?list=${list}`);
    await expect(this.page.getByRole("status")).toHaveText(/open/);
  }

  async add(title: string) {
    await this.field.fill(title);
    await this.page.getByRole("button", { name: "Add" }).click();
  }

  async remove(title: string) {
    const item = this.items.filter({ hasText: title });
    await item.getByRole("button", { name: "Delete" }).click();
  }
}
```

The locators are created in the constructor. In Selenium that would be a mistake, but here a locator is only a description. It is searched when it is used.

Methods carry the names of intentions: `add`, not `clickAddButton`. The test keeps the checks about results. The page object offers `items` and `alert`, so that the test can write `await expect(tasks.items).toHaveCount(2)` with a check that waits.

### Your own fixture

`page` is a fixture that Playwright offers. You can add your own with `test.extend`:

```typescript
// tests/fixtures.ts
import { randomUUID } from "node:crypto";
import { test as base } from "@playwright/test";
import { TaskPage } from "./task-page";

export const test = base.extend<{ tasks: TaskPage; pageErrors: void }>({
  tasks: async ({ page }, use) => {
    const tasks = new TaskPage(page);
    await tasks.open(randomUUID());
    await use(tasks);
  },

  pageErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await use();
      expect(errors, "errors in the page").toEqual([]);
    },
    { auto: true },
  ],
});

export const expect = base.expect;
```

```typescript
// tests/list.spec.ts
import { expect, test } from "./fixtures";

test("removes the right task", async ({ tasks }) => {
  await tasks.add("Buy milk");
  await tasks.add("Call Ana");
  await expect(tasks.items).toHaveCount(2);

  await tasks.remove("Buy milk");

  await expect(tasks.items).toHaveText([/Call Ana/]);
});

test("refuses spaces", async ({ tasks }) => {
  await tasks.add("   ");
  await expect(tasks.alert).toHaveText("Please enter a title");
});
```

Look at the parts. The test imports `test` from **your** file. Everything before `use` is setup, `use(value)` runs the test with this value, and everything after it is cleanup, which also runs after a failure. The fixture `tasks` opens a list with a unique name, so the two tests can run at the same time.

`pageErrors` is an **automatic** fixture. It runs for every test, without being named, and lets the test fail when the page had an exception. Use this for guards only, since a reader does not see it.

### Why fixtures and not beforeEach?

- A fixture is created only if a test asks for it. `beforeEach` runs for all.
- Setup and cleanup stand in one place.
- Fixtures can use other fixtures, and they work in every file.

### Scopes

Normal fixtures live for one test. A **worker** fixture lives for one worker process and suits expensive things, such as an account:

```typescript
export const test = base.extend<{}, { account: Account }>({
  account: [
    async ({}, use, workerInfo) => {
      const account = await createAccount(`worker-${workerInfo.workerIndex}`);
      await use(account);
      await deleteAccount(account);
    },
    { scope: "worker" },
  ],
});
```

The second type parameter is for worker fixtures. They cannot use `page`, because a page belongs to a single test.

### Do not overdo it

For five tests, no class is needed. A function `addTask(page, title)` is enough. Build a page object when several files use the same page, and leave out methods that nobody calls. A base class with fifty general methods, such as `clickElement(locator)`, only wraps Playwright and makes it harder to read.

### Exercise

Write a fixture `threeTasks` that opens a list with the tasks A, B and C and gives the page object to the test. Use the fixture `tasks`.

### Solution

```typescript
// tests/three.spec.ts
import { expect, test as base } from "./fixtures";
import type { TaskPage } from "./task-page";

const test = base.extend<{ threeTasks: TaskPage }>({
  threeTasks: async ({ tasks }, use) => {
    for (const [index, title] of ["A", "B", "C"].entries()) {
      await tasks.add(title);
      await expect(tasks.items).toHaveCount(index + 1);
    }
    await use(tasks);
  },
});

test("starts with three tasks", async ({ threeTasks }) => {
  await expect(threeTasks.items).toHaveText([/A/, /B/, /C/]);
});
```

The check in the loop is necessary. `add` returns after the click, not after the server has answered. Without waiting, the next `fill` could collide with the page emptying the field. It would be faster to create the three tasks through the API, as the next lesson shows.

### Key points

- A page object holds locators and named actions, and the test holds the checks.
- Locators may be created in the constructor, because they are resolved at each use.
- `test.extend` creates fixtures with setup before `use` and cleanup after it.
- Worker fixtures are for expensive things, and automatic fixtures for guards.

### Questions

Question: What is a fixture in Playwright, and how do you write your own?
Answer: A fixture prepares something for a test and cleans it up, like the built-in page. I write my own with test.extend: a function that does the setup, calls use with the value and cleans up afterward. A test asks for it by name, and it is created only then.

Question: Why is it fine to create locators in the constructor of a page object, unlike elements in Selenium?
Answer: A locator is only a description that is resolved again at each action. It never points to an old node. An element in Selenium is a reference to one node and becomes stale when the page is drawn again.

Question: When do you use a worker scoped fixture?
Answer: For things that are expensive to create and that tests in one worker can share, such as an account or a server on its own port. It is created once per worker process, so each parallel worker has its own. It cannot depend on page, which lives only for one test.

Question: What are the advantages of fixtures over beforeEach hooks?
Answer: They run only for tests that need them, keep setup and cleanup together, can build on each other and can be used in all files. A beforeEach hook belongs to one file or group and runs for every test there.

## API requests and test data
A browser is the slowest way to create data. To test "delete a task", you do not need to type the task into a form first. And some things have no page at all, such as an interface for other programs. Playwright has a client for HTTP that you can use alone or together with the browser.

### Testing an interface directly

```typescript
// tests/api.spec.ts
import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";

test("creates, lists and deletes a task", async ({ request }) => {
  const tasks = `http://localhost:3000/api/lists/${randomUUID()}/tasks`;

  const created = await request.post(tasks, { data: { title: "Buy milk" } });
  expect(created.status()).toBe(201);
  const task = await created.json();
  expect(task).toEqual({ id: expect.any(Number), title: "Buy milk" });

  expect(await (await request.get(tasks)).json()).toEqual([task]);

  await request.delete(`${tasks}/${task.id}`);
  expect(await (await request.get(tasks)).json()).toEqual([]);
});

test("refuses a task without a title", async ({ request }) => {
  const tasks = `http://localhost:3000/api/lists/${randomUUID()}/tasks`;

  const answer = await request.post(tasks, { data: { title: " " } });

  expect(answer.status()).toBe(422);
  expect(await answer.json()).toEqual({
    error: expect.stringMatching(/title/),
  });
});
```

No browser is started here, so these tests take a few milliseconds. `data` with an object is sent as JSON. There are also `form`, `multipart`, `params` and `headers`. A status such as 422 is no exception. You get the answer and check it yourself. `await expect(answer).toBeOK()` checks for any status from 200 to 299 and prints the body if it is something else.

`expect.any(Number)` accepts every number, which fits generated IDs. In the same way, `expect.stringMatching(/title/)` accepts every text that fits the pattern. `toMatchObject` checks only the fields that you name, while `toEqual` wants all of them.

### Prepare by API, act in the browser

This mixture is the most useful pattern for large suites:

```typescript
// tests/prepared.spec.ts
import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";

test("a deleted task is gone after loading again", async ({ page }) => {
  const list = randomUUID();
  const api = `http://localhost:3000/api/lists/${list}/tasks`;
  for (const title of ["Buy milk", "Call Ana"]) {
    await expect(await page.request.post(api, { data: { title } })).toBeOK();
  }

  await page.goto(`http://localhost:3000/?list=${list}`);
  const milk = page.getByRole("listitem").filter({ hasText: "Buy milk" });
  await milk.getByRole("button", { name: "Delete" }).click();
  await expect(milk).toHaveCount(0);

  const left = await (await page.request.get(api)).json();
  expect(left).toMatchObject([{ title: "Call Ana" }]);
});
```

The preparation goes through the API, the action through the browser, and the check looks at both. `page.request` shares the **cookies** with the page. If the page is signed in, so are these requests. The fixture `request` has cookies of its own.

### Rules for data

- **Every test creates what it changes**, with a unique name. `randomUUID()` avoids collisions between workers, projects and repetitions.
- **Do not depend on order or number** in shared lists. Search for your entry.
- **Cleanup is a courtesy.** If the run is stopped, it does not happen. So do not depend on it, and let a job remove old test data regularly.
- **A factory** creates valid data and lets the test change what matters:

```typescript
type NewUser = { name: string; email: string; role: "admin" | "reader" };

export function newUser(changes: Partial<NewUser> = {}): NewUser {
  const email = `user-${randomUUID()}@example.com`;
  return { name: "Any Name", email, role: "reader", ...changes };
}
```

`newUser({ role: "admin" })` says in the test what is special about this user.

### Many inputs

Tests are created by normal code, so a loop is enough for tables:

```typescript
for (const { title, valid } of [
  { title: "a", valid: true },
  { title: "", valid: false },
]) {
  test(`title "${title}" is ${valid ? "accepted" : "refused"}`, async () => {
    // ...
  });
}
```

Each round needs its own name. Keep such tables out of the browser when the rule can be tested in the API or directly in the code.

### Exercise

An interface returns orders in pages of 20 entries: `GET /api/orders?page=1`. Which tests do you write for the paging, and how do you create the data?

### Solution

Create a new customer and 21 orders through the API, in parallel with `Promise.all` if the server allows it. Then: page 1 has 20 entries, page 2 has 1, page 3 is empty and is no error. No order appears twice, and together there are 21, which you check with a set of IDs. Also `page=0`, `page=-1` and `page=x` give 422 or whatever is agreed. 21 is the number at the boundary. With 5 orders, paging would never begin.

### Key points

- `request` tests interfaces without a browser, and `page.request` shares the login of the page.
- Prepare data through the API and use the browser only for the part under test.
- Unique names make tests independent, and cleanup alone does not.
- Generated values are checked with `expect.any`, single fields with `toMatchObject`.

### Questions

Question: Why prepare test data through the API instead of the user interface?
Answer: It is faster and more stable, and the test fails only for reasons that belong to its subject. If the form for creating a task is broken, only its own test fails, not all tests that need a task.

Question: What is the difference between the fixture request and page.request?
Answer: Both send HTTP requests without the page. page.request uses the cookies of the browser context, so it is signed in like the page. The fixture request has a separate context, which suits pure API tests.

Question: How do you keep tests with the same server apart when they run in parallel?
Answer: Each test creates its own user, project or list with a unique name and looks only at this data. Nothing depends on the total number of entries. For expensive things, each worker gets its own one through a worker fixture.

Question: Are API tests with Playwright a replacement for unit tests?
Answer: No. They need a running server and check the interface as a whole. Rules with many cases are tested faster and more exactly in the code. API tests are a good level for status codes, permissions and the shape of the answers.
