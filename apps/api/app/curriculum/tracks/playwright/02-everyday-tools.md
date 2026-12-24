---
title: Everyday tools
level: intermediate
---

## Isolated tests, hooks and groups
Test A signs in as an admin. Test B expects a guest. If both use the same browser window, B fails, but only when A ran before it. Playwright avoids this from the beginning: every test gets its own **browser context**.

### Browser, context, page

- A **browser** is the started program. Starting it takes some time, so tests share it.
- A **context** is like a fresh private window. It has its own cookies, storage and permissions. Creating one takes a few milliseconds.
- A **page** is a tab in a context.

When a test asks for `page`, the runner creates a new context and a page in it, and closes both at the end. So nothing remains: no login, no cart, no accepted cookie banner. You do not have to clean up in the browser.

Two users in one test need two contexts:

```typescript
// tests/two-users.spec.ts
import { test, expect } from "@playwright/test";

test("a second user sees the new task after loading", async ({ browser }) => {
  const anaContext = await browser.newContext();
  const boContext = await browser.newContext();
  const ana = await anaContext.newPage();
  const bo = await boContext.newPage();
  const address = `http://localhost:3000/?list=shared-${Date.now()}`;
  await ana.goto(address);
  await bo.goto(address);

  await ana.getByLabel("New task").fill("Pay rent");
  await ana.getByRole("button", { name: "Add" }).click();
  await expect(ana.getByText("Pay rent")).toBeVisible();

  await bo.reload();
  await expect(bo.getByText("Pay rent")).toBeVisible();
  await anaContext.close();
  await boContext.close();
});
```

### The server is not isolated

The context isolates only the browser. The **data on the server** is shared by all tests. If two tests write into the same list at the same time, they disturb each other. So each test needs its own data. In our application a list name is enough:

```typescript
// tests/own-data.spec.ts
import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";

test.describe("task list", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(`http://localhost:3000/?list=${randomUUID()}`);
    await expect(page.getByRole("status")).toHaveText("0 open");
  });

  test("counts a new task", async ({ page }) => {
    await page.getByLabel("New task").fill("Water plants");
    await page.getByLabel("New task").press("Enter");
    await expect(page.getByRole("status")).toHaveText("1 open");
  });

  test("refuses an empty title", async ({ page }) => {
    await page.getByRole("button", { name: "Add" }).click();
    await expect(page.getByRole("alert")).toHaveText("Please enter a title");
    await expect(page.getByRole("status")).toHaveText("0 open");
  });
});
```

In a larger application you would create a new user or project through the API instead.

### Hooks

| Hook | Runs |
|---|---|
| `beforeEach`, `afterEach` | around every test in this file or group |
| `beforeAll`, `afterAll` | once in each worker process, for this file or group |

`beforeAll` has a trap. It does not get the `page` of the tests. And after a failed test the runner starts a new worker process, so `beforeAll` runs **again**. It must be able to run twice without harm. For sharing setup between files, fixtures are better. A later lesson builds one.

### Groups, tags and notes

`test.describe` groups tests and gives them a common setup. Tags mark tests for a selection:

```typescript
test("pays with a card", { tag: "@smoke" }, async ({ page }) => {
  // ...
});
```

```bash
npx playwright test --grep @smoke
npx playwright test --grep-invert @slow
```

| Note | Meaning |
|---|---|
| `test.only` | run only this one, for work on your computer |
| `test.skip(condition, "reason")` | do not run it here |
| `test.fixme` | does not work and must be repaired, so it is not run |
| `test.fail` | runs and is **expected** to fail, because of a known bug |
| `test.slow` | three times the time limit |

A forgotten `test.only` in the repository means that the build runs a single test and is green. The setting `forbidOnly` for the build server turns it into an error.

### Steps

`test.step("pay", async () => { ... })` gives a part of a test a name. The report and the trace then show "pay" with its actions inside. For a long journey this makes the failure much easier to read.

### Exercise

A file has `beforeAll` that creates the user "test@example.com" through the API. It works for weeks. Then one test fails, and all following ones fail with "email is already taken". Explain and repair it.

### Solution

After the first failure, the runner ended the worker and started a new one for the remaining tests. `beforeAll` ran a second time, and the user already existed. Create the user with a unique email, such as `` `user-${randomUUID()}@example.com` ``. This also helps when several workers run the same file for different browsers. If the user is cheap to create, use `beforeEach`, so that the tests do not share it at all.

### Key points

- Every test gets a new context with its own cookies and storage.
- The server data is shared, so each test needs its own user, project or list.
- `beforeAll` can run several times, because failures start a new worker.
- `forbidOnly` protects the build from a forgotten `test.only`.

### Questions

Question: What is a browser context?
Answer: An isolated session inside a running browser, comparable to a new private window. It has its own cookies, storage and permissions and is created in milliseconds. Playwright gives every test its own one, and a test with two users creates two.

Question: Every test has its own context, and yet two tests disturb each other. How is this possible?
Answer: The context isolates only the browser. Both tests change the same data on the server, for example the same account. Each test needs its own data with unique names, or its own user for each worker.

Question: Why may beforeAll run more than once?
Answer: It runs once for each worker process. When a test fails, the runner discards the worker and continues in a new one, and beforeAll runs again there. The same happens when a group is distributed over workers. So it must not depend on being the first run.

Question: What do you use test.fail for?
Answer: For a known bug that is documented by a test. The test runs and is expected to fail. When the bug is fixed, the test passes and is reported as unexpected, and I remove the note. With skip nobody would notice the repair.

## Configuration and projects
So far every test contained the address of the server, and you had to start the server yourself. In a team, tests must run on each laptop, on the build server and against a test system, in several browsers. All this belongs in one file, `playwright.config.ts`.

### A complete example

```typescript
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  timeout: 30_000,
  expect: { timeout: 5_000 },
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [["github"], ["html"]] : "list",
  use: {
    baseURL: process.env.BASE_URL ?? "http://localhost:3000",
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    locale: "en-US",
    timezoneId: "Europe/Berlin",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
    { name: "phone", use: { ...devices["Pixel 7"] }, grep: /@phone/ },
  ],
  webServer: {
    command: "node server.mjs",
    url: "http://localhost:3000",
    reuseExistingServer: !process.env.CI,
  },
});
```

`CI` is a variable that most build servers set. Now go through the parts.

### The part use

`use` contains the settings for the browser and the context of all tests.

- `baseURL` is put in front of relative addresses. Tests write `page.goto("/?list=a")` and `toHaveURL("/orders")`, and one variable sends the whole suite to another system.
- `locale` and `timezoneId` make dates and numbers the same on every machine. Without them, a test passes in Berlin and fails on a server in UTC.
- `trace`, `screenshot` and `video` say when evidence is kept.

Every option can be changed for one file or group with `test.use({ locale: "de-DE" })`.

### Projects

A **project** is a named set of settings. Without a filter, each test runs once in each project. So the same test runs in Chromium and WebKit without a word in the test itself. `devices` is a list of ready descriptions with window size, scale and user agent. `Pixel 7` is an **emulation**: Chromium with the size, touch and name of a phone. It finds layout mistakes, but it is not a real phone.

A project can also have its own folder, its own `grep`, and `dependencies`: projects that must run before. The next lesson uses this for signing in.

### Starting the server

`webServer` starts your application before the tests, waits until `url` answers, and stops it at the end. With `reuseExistingServer`, a server that is already running on your laptop is used. On the build server this is switched off, so that no old process is tested by mistake. You can give a list if you need a backend and a frontend.

Test the **built** version in the build, for example with the command `npm run build && npm start`. A development server compiles pages at the first visit. That is slow and leads to time limits that nobody understands.

### Options on the command line

```bash
npx playwright test --project=chromium
BASE_URL=https://staging.example.com npx playwright test
npx playwright test --workers=1 --retries=0
npx playwright test --repeat-each=20 -g "adds a task"
npx playwright test --last-failed
```

The command line wins over the file. `--repeat-each` runs a test many times and is excellent for finding out whether it is stable.

### Secrets

Passwords do not belong in this file. Read them from environment variables. For your laptop, a file `.env` can hold them if you load it at the top of the configuration and keep it out of version control.

### Exercise

Your tests should run (1) on each change in Chromium only, (2) every night in three browsers, (3) after a release only as a short check against production. How do you set this up without three configuration files?

### Solution

Define three projects for the browsers and mark the harmless, important tests with `@smoke`. Then choose on the command line:

```bash
npx playwright test --project=chromium
npx playwright test
BASE_URL=https://www.example.com npx playwright test --grep @smoke \
  --project=chromium
```

For the third call, `webServer` must not start anything. Set it to `undefined` in the configuration when `BASE_URL` is given. Smoke tests against production may only read or use a special test account.

### Key points

- `baseURL` and environment variables let one suite run against any system.
- Fix the language and the time zone, so that results are the same everywhere.
- Projects run the same tests with different browsers or devices.
- `webServer` starts the application and waits until it answers.

### Questions

Question: What are projects in Playwright?
Answer: Named groups of settings, for example one for each browser or device. The runner executes the tests once in every project. They can also have their own folders, filters and dependencies, so that a login runs before the other tests.

Question: How do you run the same tests against staging and against your laptop?
Answer: Tests use relative addresses, and baseURL comes from an environment variable with localhost as the default. The webServer entry starts the local server only if no outside address is given. Accounts and passwords also come from the environment.

Question: Does testing with devices["Pixel 7"] replace a real phone?
Answer: No. It is a desktop engine with the window size, touch events and user agent of the phone. It finds problems of the layout and of code that looks at the device. Real performance, the keyboard on the screen and faults of a certain system need a real device.

Question: A test with dates passes on your computer and fails in the build. What do you suspect?
Answer: The machines have different time zones or languages. I set timezoneId and locale in the configuration, so that the browser behaves the same everywhere. If the server formats the date, its time zone must be fixed too.

## Signing in once
Nearly every application has a login. If 200 tests fill in the form, you wait 200 times, and one hiccup in the login turns the whole suite red. It is better to sign in **once**, save the state and let the other tests begin with it.

### Saving the state

After a login, the browser holds a cookie or a token in local storage. `storageState` writes both into a file.

```typescript
// auth.setup.ts
import { test as setup, expect } from "@playwright/test";

setup("sign in", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(process.env.TEST_EMAIL ?? "");
  await page.getByLabel("Password").fill(process.env.TEST_PASSWORD ?? "");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Welcome" })).toBeVisible();

  await page.context().storageState({ path: ".auth/user.json" });
});
```

The check before saving is essential. Without it, the state may be saved before the server has set the cookie, and all tests begin as guests.

In the configuration, this file becomes a project on which the others depend:

```typescript
projects: [
  { name: "setup", testMatch: /.*\.setup\.ts/ },
  {
    name: "chromium",
    use: { ...devices["Desktop Chrome"], storageState: ".auth/user.json" },
    dependencies: ["setup"],
  },
],
```

Now every test in `chromium` begins signed in. If the setup fails, the dependent tests do not run, and you see one clear failure instead of 200.

> The file contains a **valid session**. Put `.auth` into `.gitignore`, and do not keep it as a build artifact. Whoever has it is signed in.

### Signing in through the API

If the login has an interface, use it. It takes a fraction of the time:

```typescript
setup("sign in by API", async ({ request }) => {
  const answer = await request.post("/api/login", {
    data: {
      email: process.env.TEST_EMAIL,
      password: process.env.TEST_PASSWORD,
    },
  });
  expect(answer.ok()).toBeTruthy();
  await request.storageState({ path: ".auth/user.json" });
});
```

`request` is a client for HTTP that keeps cookies like a browser. The login form itself still gets its own tests.

### Tests without a login, and several roles

One group of tests needs a guest. It can throw the state away:

```typescript
test.use({ storageState: { cookies: [], origins: [] } });
```

For several roles, save several files, such as `admin.json` and `reader.json`. A group chooses with `test.use({ storageState: ".auth/admin.json" })`. If one test needs both at the same time, create two contexts: `browser.newContext({ storageState: ".auth/admin.json" })`.

### One account for everyone?

Tests run in parallel. If all of them use the same account and change its cart, its settings or its orders, they get in each other's way. There are three levels:

1. Tests only read: one shared account is enough.
2. Tests change data of the account: one account for each **worker**. The number `test.info().parallelIndex` goes from 0 to the number of workers minus one, and you can choose the account by it.
3. Tests change something global, such as the settings of a company: a new company for each test, or run these tests one after the other.

### When the state does not work

- The token has **expired**. The file is from yesterday. The setup project creates it new in every run, so do not skip it.
- The application keeps its login in **session storage**. `storageState` does not save this, because it belongs to a single tab. Then save the content yourself and set it with `page.addInitScript` before the page loads.
- The login is kept in IndexedDB. There is an option for it: `storageState({ path, indexedDB: true })`.
- The state was saved for `localhost`, and the tests run against another address. Cookies belong to one domain.

### Exercise

All tests suddenly begin on the login page, although the project `setup` is green. How do you find the reason?

### Solution

Look into `.auth/user.json`. If `cookies` and `origins` are empty, the state was saved too early, or the login lives in session storage. Add a check that is only true after the login. If there is a cookie, compare its `domain` and `expires` with the address and the time of the test, and look at `secure`: such a cookie is not sent over plain HTTP, with an exception for localhost in some browsers. If all of this fits, open the trace of a test and look at the first request: does it send the cookie, and what does the server answer?

### Key points

- Sign in once in a setup project, save `storageState`, and let the other projects depend on it.
- Wait for a sign of the successful login before you save.
- The saved file is a valid session, so keep it out of version control and artifacts.
- Give each worker its own account if tests change data of the account.

### Questions

Question: What do you gain by saving the signed in state, and when does sharing one account cause trouble?
Answer: Tests start signed in, which saves time and avoids repeating the form. One account causes trouble when tests run in parallel and change the same data, such as a cart. Then I give each worker its own account.

Question: How do you test an application with an admin and a normal user in the same test?
Answer: I save one state file for each role and create two contexts in the test, each with its own storageState. Then I have two pages that are signed in as different people at the same time.

Question: Why must the file with the saved state not be committed?
Answer: It contains cookies or tokens of a real session. Anyone with the file can use the account without a password until the session ends. It belongs in .gitignore and is created again in each run.

Question: What does storageState not contain?
Answer: It contains cookies and local storage, and IndexedDB if I ask for it. Session storage is missing, because it belongs to a single tab. If the application keeps its token there, I must save it and set it myself with an init script.

## Watching and replacing network requests
How does your page look when the server answers with an error, needs ten seconds or returns an empty list? With the real server you can hardly produce this on demand. Playwright sits between page and network. It can watch requests, answer them itself, change them or stop them.

### Answering a request yourself

```typescript
// tests/errors.spec.ts
import { test, expect } from "@playwright/test";

test("shows a message when tasks cannot load", async ({ page }) => {
  await page.route("**/api/lists/*/tasks", (route) =>
    route.fulfill({ status: 500, json: { error: "broken" } }),
  );

  await page.goto("http://localhost:3000/?list=any");

  await expect(page.getByRole("alert")).toHaveText("Tasks could not be loaded");
});

test("shows many tasks without a server full of data", async ({ page }) => {
  const tasks = Array.from({ length: 200 }, (_, i) => ({
    id: i,
    title: `Task ${i}`,
  }));
  await page.route("**/api/lists/*/tasks", (route) =>
    route.fulfill({ json: tasks }),
  );

  await page.goto("http://localhost:3000/?list=any");

  await expect(page.getByRole("listitem")).toHaveCount(200);
});
```

`page.route` takes a pattern and a function. In the pattern, `**` stands for any text and `*` for any text without a slash. A regular expression or a function works too. Register the route **before** the step that causes the request, here before `goto`.

| Method on `route` | Effect |
|---|---|
| `fulfill({ status, json, body, headers })` | answer without asking the server |
| `continue({ headers, postData })` | pass on, perhaps changed |
| `fetch()` | ask the server, so that you can change the answer |
| `abort()` | end it with a network error |
| `fallback()` | pass on to the next matching route |

Change a real answer like this:

```typescript
await page.route("**/api/prices", async (route) => {
  const answer = await route.fetch();
  const prices = await answer.json();
  await route.fulfill({ response: answer, json: { ...prices, pen: 0 } });
});
```

Only the price of the pen is invented, and the rest is real. So the test does not break when a new field is added.

### Waiting for a request

Sometimes you want to know what the page sends. Begin to wait **before** the click, or the request may be over before you listen:

```typescript
// tests/request.spec.ts
import { test, expect } from "@playwright/test";

test("sends the title to the server", async ({ page }) => {
  await page.goto("http://localhost:3000/?list=request");
  const waiting = page.waitForRequest(
    (request) => request.method() === "POST" && request.url().includes("/tasks"),
  );

  await page.getByLabel("New task").fill("Buy milk");
  await page.getByRole("button", { name: "Add" }).click();

  const request = await waiting;
  expect(request.postDataJSON()).toEqual({ title: "Buy milk" });
});
```

There is no `await` in front of `page.waitForRequest`. It only starts the waiting. The `await` comes after the click. The same pattern works with `waitForResponse`. Prefer to check what the user sees, and look at requests only if the request itself is the subject, for example for statistics or to see that nothing is sent twice.

### Blocking what disturbs

Statistics, advertising and chat windows from other companies make tests slow and unstable:

```typescript
await context.route(/analytics|chat-widget/, (route) => route.abort());
```

On `context`, a route counts for all pages, including new windows. The route of a page comes first if both match.

### Recording

`page.routeFromHAR("orders.har", { update: true })` records the traffic into a file, and without `update` the page gets the answers from this file. This is practical for a page with fifty requests. But the recording becomes old, and it can contain personal data and tokens. Look at it before you commit it.

### The price of invented answers

Each answer that you write is a **belief** about the server. If the field `title` is renamed to `name` there, your tests stay green and the application is broken. So keep some journeys with the real server, and check the shape of your invented data, for example with the types that are generated from the description of the interface.

Service workers can also answer requests of the page. Your route may then see nothing. Turn them off for such tests with `serviceWorkers: "block"` in `use`.

### Exercise

Write a test that a loading mark is shown while the list is loading. The real server answers in five milliseconds.

### Solution

```typescript
// tests/loading.spec.ts
import { test, expect } from "@playwright/test";

test("shows that it is loading", async ({ page }) => {
  let release = () => {};
  const gate = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/api/lists/*/tasks", async (route) => {
    await gate;
    await route.fulfill({ json: [] });
  });

  await page.goto("http://localhost:3000/?list=any");
  await expect(page.getByRole("status")).toHaveText("Loading");

  release();
  await expect(page.getByRole("status")).toHaveText("0 open");
});
```

The answer waits at a gate that the test opens itself. A fixed delay of two seconds would also work most of the time, but it is slower, and with the gate no race is possible.

### Key points

- `page.route` answers, changes or stops requests, and it must be registered before they start.
- Use it for errors, slow answers, empty lists and services of others.
- Begin waiting for a request before the action that causes it.
- Invented answers can become wrong without notice, so keep some tests with the real server.

### Questions

Question: What do you gain and what do you risk when a browser test uses faked API answers?
Answer: I can test rare cases such as errors and empty lists quickly and reliably. The risk is that the fake no longer matches the real interface, so tests pass while the application is broken. So I keep some tests with the real server and check the shape of the fake data.

Question: Your route handler is never called. What are possible reasons?
Answer: It was registered after the request had been sent, the pattern does not match the full address, a service worker answers the request, or the request comes from the server and not from the browser. I print all requests with page.on("request") to see what happens.

Question: Why must waitForResponse start before the click?
Answer: The request may be answered before the test begins to listen, and then it waits until the time limit. I store the promise first, click, and then await the promise.

Question: How do you test a state that lasts only a moment, such as a loading mark?
Answer: I hold the answer back in a route handler with a promise that the test resolves itself. While it is open, I check the loading mark. Then I release the answer and check the result. So there is no race and no fixed delay.

## New windows, dialogs, frames and downloads
Not everything happens in the page itself. A link opens a new tab, a script asks "Are you sure?", a payment form is in a frame, a report is downloaded. Playwright treats most of these as **events**, and one pattern fits nearly all of them.

### The pattern

1. Start to wait for the event, without `await`.
2. Do what causes it.
3. `await` the event.

```typescript
// tests/events.spec.ts
import { test, expect } from "@playwright/test";

test("new tab and download", async ({ page }) => {
  await page.setContent(`
    <a href="about:blank" target="_blank">Terms</a>
    <a download="report.csv" href="data:text/csv,item%0Apen">Export</a>`);

  const popupPromise = page.waitForEvent("popup");
  await page.getByRole("link", { name: "Terms" }).click();
  const popup = await popupPromise;
  await expect(popup).toHaveURL("about:blank");

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("link", { name: "Export" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("report.csv");

  const parts: Buffer[] = [];
  for await (const part of await download.createReadStream()) parts.push(part);
  expect(Buffer.concat(parts).toString()).toBe("item\npen");
});
```

`popup` is a normal page with all methods. You do not have to switch back and forth. The old page stays usable, because each page is its own object. For a downloaded file, `download.saveAs(path)` stores it. Here the content is read directly and compared, which is better than checking only the name.

### Dialogs

`alert`, `confirm` and `prompt` are windows of the browser. By default Playwright **dismisses** them at once, like a click on Cancel, so that a test does not hang. If you need something else, register a listener before the action:

```typescript
// tests/dialog.spec.ts
import { test, expect } from "@playwright/test";

test("deletes after a confirmation", async ({ page }) => {
  await page.setContent(`
    <button onclick="out.textContent = confirm('Delete it?') ? 'gone' : 'kept'">
      Delete</button> <p id="out"></p>`);
  const out = page.locator("#out");

  await page.getByRole("button", { name: "Delete" }).click();
  await expect(out).toHaveText("kept");

  page.once("dialog", async (dialog) => {
    expect(dialog.message()).toBe("Delete it?");
    await dialog.accept();
  });
  await page.getByRole("button", { name: "Delete" }).click();
  await expect(out).toHaveText("gone");
});
```

Do not use the pattern with `waitForEvent("dialog")` and a click that you await. The click does not finish while the dialog is open, and nobody closes it. If you register a listener, it **must** accept or dismiss, otherwise the page hangs.

Many modern "dialogs" are normal HTML. Then `getByRole("dialog")` finds them, and you need nothing special.

### Frames

```typescript
const payment = page.frameLocator("iframe[title='Payment']");
await payment.getByLabel("Card number").fill("4242 4242 4242 4242");
await page.getByRole("button", { name: "Pay" }).click();
```

`frameLocator` goes into the frame for this locator only. There is no switching, and nothing to forget. Frames inside frames are chained. For a frame from another company, such as a payment provider, use its official test data and keep the number of these tests small, because you do not control that page.

### Shadow DOM

Web components hide their inside in a shadow root. CSS and role locators of Playwright look into **open** shadow roots by themselves, so usually you notice nothing. XPath does not do this. Closed roots are out of reach.

### Permissions and location

```typescript
test.use({
  permissions: ["geolocation"],
  geolocation: { latitude: 28.57, longitude: 77.32 },
});
```

The browser then does not ask, and the page gets this place. In the same way you can allow notifications or the clipboard.

### Errors in the console

A page can look right and still report errors. A listener collects them:

```typescript
const errors: string[] = [];
page.on("pageerror", (error) => errors.push(error.message));
await page.goto("/");
expect(errors).toEqual([]);
```

`pageerror` is an exception in the page that nobody caught. `console` gives all messages. Put this into a fixture, and every test finds such faults without extra work.

### Exercise

A click on "Print invoice" opens a new tab that shows the invoice and calls `window.print()`. How do you check the amount in it?

### Solution

```typescript
const tabPromise = page.waitForEvent("popup");
await page.getByRole("button", { name: "Print invoice" }).click();
const invoice = await tabPromise;
await expect(invoice.getByTestId("total")).toHaveText("120.00 EUR");
```

In headless mode no print window appears. With a visible browser it may block the tab. In that case replace the function before any page loads: `await page.context().addInitScript(() => { window.print = () => {}; })`. The init script also counts for the new tab, because it belongs to the context.

### Key points

- Start to wait for the event, do the action, then await the event.
- A popup is a separate page object, and no switching is needed.
- Dialogs are dismissed by default, and your own listener must accept or dismiss.
- `frameLocator` reaches into frames, and open shadow roots are searched by themselves.

### Questions

Question: How do you test a link that opens a new tab?
Answer: I create the promise with page.waitForEvent("popup"), click the link, and await the promise. The result is a normal page object on which I can check things. The first page stays available, so I need not switch.

Question: What happens with a confirm dialog if the test does nothing about it?
Answer: Playwright dismisses it automatically, so the page gets false, as if the user had pressed Cancel. If the test should confirm, I register page.once("dialog", ...) before the action and call accept in it.

Question: How do you work with elements inside an iframe?
Answer: With page.frameLocator and a selector for the frame, followed by the usual locators. It applies only to that locator, so there is no global switch that somebody could forget to undo.

Question: How do you find JavaScript errors that are not visible on the page?
Answer: I listen to the event pageerror, which reports uncaught exceptions, and if necessary to console messages of the type error. A shared fixture collects them and lets the test fail at the end if there are any.
