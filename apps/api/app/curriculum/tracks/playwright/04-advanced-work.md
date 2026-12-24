---
title: Advanced work
level: advanced
---

## Finding out why a test fails
A test is red on the build server and green on your computer. You were not there when it happened. Playwright can record the complete run, so that you can look at it afterward step by step. If you know the right tool for each situation, you rarely have to guess.

### Four tools

| Tool | Start it with | Use it |
|---|---|---|
| UI mode | `npx playwright test --ui` | while writing and repairing on your computer |
| Inspector | `npx playwright test --debug` | to go through a test step by step |
| Trace viewer | `npx playwright show-trace trace.zip` | for failures on the build server |
| Code generator | `npx playwright codegen localhost:3000` | to get a first draft and good locators |

**UI mode** shows all tests, runs them again when a file changes, and keeps a picture of the page for each action. You can click back to any step.

**The inspector** stops before each action and marks the element. With `await page.pause()` in the test, it stops exactly there. While it is stopped, you can try locators.

**The generator** writes a test while you click through the page. Take its locators, but not the test as it is. It records what you did, not what you meant, and it has few checks.

### The trace

A **trace** is a file with everything that happened: each action with the page before and after it, network requests with their answers, console messages, and the source of the test. The pages in it are not pictures but real copies of the DOM, so you can open the developer tools and look at elements.

```typescript
use: {
  trace: "on-first-retry",
}
```

| Value | Records |
|---|---|
| `"on-first-retry"` | only the first repetition of a failed test |
| `"retain-on-failure"` | every test, but keeps only the failed ones |
| `"on"` | everything, which makes files large and tests slower |
| `"off"` | nothing |

With `on-first-retry` you see the repetition and not the original failure. If the repetition passes, you have a trace of a good run. If you search for a rare fault, use `retain-on-failure`.

### Reading a trace

Go through it in this order:

1. **The last action** and its call log. What was it waiting for?
2. **The page at that moment.** Is it the page that you expected? A login page? An open dialog?
3. **The network** shortly before. Is there a red entry, a status 401 or 500, or a request that never ended?
4. **The console.** An exception explains why a button has no effect.
5. **The time axis.** Is there a long gap? Did the click come before the scripts of the page were loaded?

The last point leads to a typical fault. A page that is rendered on the server shows its button at once, but the script that reacts to it comes later. The test clicks in between, and nothing happens. All checks before the click are fulfilled, since the button is visible and enabled. A very fast user has the same problem. The good solution is in the page: disable the button until the script is ready. In the test, repeat the click together with the check for its effect:

```typescript
await expect(async () => {
  await page.getByRole("button", { name: "Menu" }).click();
  await expect(page.getByRole("menu")).toBeVisible({ timeout: 1000 });
}).toPass();
```

Do this only for actions that may be repeated without harm.

### More detail

`DEBUG=pw:api npx playwright test` prints every step into the terminal. A failed test also writes a file `error-context.md` with a description of the page as a tree of roles and names. Often it shows at once that the button has a different name than the test expects.

### Repeat on purpose

If a fault appears once in thirty runs, let it appear more often: `--repeat-each=50`, more workers than the processor has cores, a slow network with a delay in `page.route`. When it fails every time, you can search. After the repair, run the same command again.

### Exercise

The trace shows: click on "Save" at 1.2 seconds. The page stays the same. Under network there is no request after the click. The console shows `TypeError: Cannot read properties of null` at 0.9 seconds. What do you conclude?

### Solution

The script broke off **before** the click, while it was setting up the page. So the function that should react to the button was never connected. The click itself worked, which is why Playwright reports no error for it. This is a fault of the application and not of the test. A longer time limit would not help. Look at the place in the source that the console names, and find out why the value is missing, for example because an answer came without a field that the page expects.

### Key points

- UI mode on your computer, the trace for failures elsewhere.
- Read the last action, the page, the network and the console, in this order.
- `on-first-retry` records the repetition, and `retain-on-failure` the failure itself.
- A click without effect often means that the script of the page was not ready or had broken off.

### Questions

Question: A test fails only on the build server. How do you find the cause?
Answer: I open its trace, look at the last action and its log, then at the page, the network and the console at that moment. Then I compare with a local run in the same browser and with the same number of workers. With repeat-each and a slowed network I try to get the fault locally.

Question: What is the difference between trace on-first-retry and retain-on-failure?
Answer: on-first-retry records only the first repetition, which costs almost nothing, but the original failure is not recorded. retain-on-failure records every test and throws the good ones away, so I get the real failure at the price of slower runs.

Question: A click on a button has no effect, although Playwright reports no error. What could be the reason?
Answer: The button was visible and enabled, but its script was not connected yet, or it had failed before. I look in the trace at the console and at the time when the scripts were loaded. The page should enable the button only when it is ready.

Question: What do you think of tests from the code generator?
Answer: It is good for finding locators and for a first draft. But it records my clicks and not my intention, repeats steps and has few checks. I rewrite the result with page objects, own data and checks for what matters.

## Parallel runs, retries and the build server
A suite of 300 browser tests can take an hour or five minutes. The difference is how many tests run side by side. Playwright was built for this, but it works only if the tests really are independent.

### Workers

The runner starts several **worker processes**. Each has its own browser. By default different **files** run in parallel, and the tests in one file run one after the other in the same worker. With `fullyParallel: true`, the tests of a file are distributed too.

- `--workers=4` or `workers: "50%"` sets the number. By default it is half of the logical processor cores.
- `test.describe.configure({ mode: "serial" })` keeps a group together and in order. If one fails, the rest is skipped. Use it only if there is no other way, because the tests then depend on each other.
- `test.info().parallelIndex` is a number that is unique among the running workers. With it you can choose an account or a database.

More workers are not always faster. If the processor or the test server is overloaded, everything becomes slow, and time limits are exceeded. Measure with 2, 4 and 8.

### Several machines

**Sharding** splits the suite:

```bash
npx playwright test --shard=1/4
npx playwright test --shard=2/4
```

Each of four machines runs its quarter. The reports are written in the `blob` format and joined at the end:

```yaml
jobs:
  test:
    runs-on: ubuntu-latest
    strategy:
      fail-fast: false
      matrix:
        shard: [1, 2, 3, 4]
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22 }
      - run: npm ci
      - run: npx playwright install --with-deps chromium
      - run: npx playwright test --shard=${{ matrix.shard }}/4 --reporter=blob
      - if: ${{ !cancelled() }}
        uses: actions/upload-artifact@v4
        with:
          name: report-${{ matrix.shard }}
          path: blob-report
```

A last job downloads all four parts into one folder and runs `npx playwright merge-reports --reporter=html ./all-reports`. `--with-deps` also installs the system libraries that the browser needs. `fail-fast: false` lets the other parts finish when one fails, and `!cancelled()` keeps the report of failed runs, which is when you need it.

### Retries

`retries: 2` runs a failed test up to two more times, in a new worker. There are three results:

| Result | Meaning |
|---|---|
| passed | at the first try |
| **flaky** | failed first and passed later |
| failed | failed every time |

Flaky tests do not make the build red. This is convenient and dangerous. The cause may be a race in the product that users meet too. So treat the list of flaky tests in the report as work. The option `--fail-on-flaky-tests` turns them into failures, for example in the nightly run.

### Common causes

| Cause | Repair |
|---|---|
| Two tests change the same data | own data for each test |
| A value was read once and compared | a check that waits, on the locator |
| `waitForTimeout` | wait for the condition |
| The test clicks before the page is ready | page enables the button later, or repeat with `toPass` |
| Animations | `toHaveScreenshot` turns them off, or set `reducedMotion: "reduce"` |
| Time and date | fixed time zone and a controlled clock |
| Services of others | block or replace them |

### Speed

- Sign in once and reuse the state.
- Prepare data through the API.
- Block statistics and advertising.
- Test against a built version, not a development server.
- Move rules with many cases to lower levels. This helps most.
- `--only-changed=main` runs only test files that a branch has changed, as an early check. It does not replace the full run.

### Exercise

With one worker, all 120 tests pass. With six workers, five to ten fail, each time others. Describe your next steps.

### Solution

Different tests fail each time, so it is not a single bad test but something that they share. First check whether the machine is overloaded: watch processor and memory, and run with three workers. If the failures vanish, it may be the test server or the laptop. If they remain, look at two failures in the trace. Do the data belong to the test? A foreign entry in a list, a wrong number or a sudden logout point to a shared account. Logout is typical when an application allows only one session for each user. Then give each worker its own account by `parallelIndex`. Afterward run `--repeat-each=5` with six workers as a proof.

### Key points

- Files run in parallel by default, and single tests with `fullyParallel`.
- Shards split the suite over machines, and blob reports are joined.
- A flaky result means that the test failed once, so it is work and not success.
- Independent data matters more for parallel runs than any setting.

### Questions

Question: A test fails often on the build server but passes after a retry. Why is it wrong to be satisfied with the retry?
Answer: The failure can come from a real race in the product or from shared data, and the retry only hides it. I use the trace of the failed run to find the cause and keep a list of tests that needed retries. A nightly run can fail on flaky tests.

Question: What is the difference between workers and shards?
Answer: Workers are processes on one machine that run tests in parallel. Shards divide the suite into parts for several machines, and each machine uses several workers again. With shards I join the reports at the end.

Question: What does fullyParallel change?
Answer: Without it, tests in one file run in order in one worker, and only files run in parallel. With it, all tests are distributed. This balances the time better, but tests of a file must not depend on each other.

Question: How do you give each worker its own user?
Answer: I use a worker scoped fixture that creates or chooses an account by test.info().parallelIndex and saves its signed in state. All tests in the worker use it. So two tests that run at the same time never change the same account.

## Pictures, accessibility, devices and time
A test finds the button and clicks it. The test is green, but the button is white on white. Functional tests do not see that. This lesson shows checks for the look of a page and for people who use a screen reader, and how to control time and devices.

### Comparing pictures

```typescript
await expect(page).toHaveScreenshot("start.png");
await expect(page.getByRole("table")).toHaveScreenshot("prices.png", {
  mask: [page.getByTestId("date")],
  maxDiffPixelRatio: 0.01,
});
```

The first run finds no picture, saves one and fails with the message that it did not exist. You look at it and commit it. From then on, each run compares. After an intended change, run `npx playwright test --update-snapshots`, and look at the new pictures in the review.

Playwright helps with stability: it takes pictures until two in a row are equal, turns off animations and hides the text cursor. You must do the rest:

- Pictures depend on the **system and its fonts**. The file name contains the browser and the system, such as `start-chromium-linux.png`. Create them where they are compared, usually in the container of the build.
- Hide what changes, with `mask` or fixed data.
- Take pictures of small parts and not of whole pages. Otherwise one changed line in the header breaks fifty tests.

Use this for things where the look is the subject: diagrams, printed pages, a library of components. For behavior, normal checks are clearer.

### The structure instead of pixels

An **ARIA snapshot** describes a page as a tree of roles and names, like a screen reader sees it.

```typescript
// tests/structure.spec.ts
import { test, expect } from "@playwright/test";

test("structure of the page", async ({ page }) => {
  await page.goto(`http://localhost:3000/?list=${Date.now()}`);
  await page.getByLabel("New task").fill("Buy milk");
  await page.getByRole("button", { name: "Add" }).click();

  await expect(page.locator("body")).toMatchAriaSnapshot(`
    - heading "Tasks" [level=1]
    - textbox "New task"
    - button "Add"
    - list "Open tasks":
      - listitem:
        - text: Buy milk
        - button "Delete"
    - status: 1 open
  `);
});
```

It does not change with colors or spacing, but it does when a label or a heading disappears. Parts that you leave out are not checked.

### Accessibility

Locators by role already find many problems. For a broader check, the package `@axe-core/playwright` runs a set of rules in the page:

```typescript
import AxeBuilder from "@axe-core/playwright";

const result = await new AxeBuilder({ page }).analyze();
expect(result.violations).toEqual([]);
```

It finds missing labels, weak contrast or wrong roles. Automatic rules find only a part of all problems. Whether the order of the keyboard focus makes sense must still be tried by a person. A short test that uses a form only with `Tab`, `Space` and `Enter` is a good addition.

### Devices and settings

```typescript
test.use({
  viewport: { width: 390, height: 844 },
  colorScheme: "dark",
  locale: "de-DE",
  reducedMotion: "reduce",
});
```

`page.emulateMedia({ media: "print" })` shows the version for printing. `await context.setOffline(true)` cuts the network. All of this is emulation in a desktop browser. It is useful for layout and logic, but it does not replace one look at a real phone.

### Controlling time

"The session ends after 30 minutes" cannot be tested by waiting. Playwright can take over the clock of the page:

```typescript
// tests/clock.spec.ts
import { test, expect } from "@playwright/test";

test("warns after thirty minutes", async ({ page }) => {
  await page.clock.install({ time: new Date("2031-05-01T10:00:00Z") });
  await page.setContent(`<p role="status">active</p><script>
    setTimeout(() => {
      document.querySelector("p").textContent = "session ended";
    }, 30 * 60 * 1000)</script>`);

  await page.clock.fastForward("29:00");
  await expect(page.getByRole("status")).toHaveText("active");

  await page.clock.fastForward("01:00");
  await expect(page.getByRole("status")).toHaveText("session ended");
});
```

`install` must come before the page loads its scripts. `fastForward` jumps and runs timers that are due. If you only need a certain date, `page.clock.setFixedTime(...)` is enough. It affects the browser only. The server still has the real time.

### Exercise

A page shows a diagram that is drawn on a canvas, with today's date below it. A picture test fails every day. How do you make it stable without giving up the comparison?

### Solution

Three things must be fixed: the data, the date and the environment. Answer the request for the data with `page.route`, so the curve is always the same. Fix the clock with `page.clock.setFixedTime`, or mask the line with the date. Take the picture only of the element with the diagram. Create the reference picture in the same container in which the build runs. A canvas has no elements inside, so a picture is the right means here. For the numbers behind it, write a normal test of the function that calculates them.

### Key points

- Compare pictures only of small, stable parts, and create them in the environment of the build.
- ARIA snapshots check structure and names without depending on the look.
- Automatic accessibility rules find a part of the problems and are a good beginning.
- `page.clock` controls the time in the page, not on the server.

### Questions

Question: When are screenshot comparisons useful, and what makes them unstable?
Answer: They are useful when the look itself matters, such as diagrams, print layouts or a component library. They become unstable through different fonts and systems, changing data, dates and animations. I fix the data, mask changing parts and create the pictures in the build container.

Question: How do you test that a session ends after 30 minutes?
Answer: I install the clock of Playwright before the page loads and move it forward by 29 minutes and then one more. So both sides of the limit are tested in milliseconds. If the server decides about the end, I need a setting or a clock there too, because the browser clock does not affect it.

Question: What does an ARIA snapshot check?
Answer: It compares the tree of roles, names and texts, so what a screen reader would present. It does not depend on colors or layout. It fails when a heading, a label or a button disappears or changes its name.

Question: Does an automatic accessibility scan prove that a page is accessible?
Answer: No. It finds rule violations such as missing labels or low contrast, which is only a part of the problems. Whether the keyboard order makes sense and texts are understandable needs a person. I still run it in the build, because it stops simple mistakes from coming back.

## How Playwright works inside, and how it compares
You can use Playwright without knowing its inside. But some behavior becomes clear only when you do: why it is fast, why a variable from the test is missing in the page, and which tasks other tools do better.

### One connection

Your test runs in a Node process, not in the browser. Playwright starts the browser and keeps **one open connection** to it, over a pipe or a WebSocket. Through it, commands go to the browser and events come back at any time: a request was sent, a page was opened, a dialog appeared. For Chromium it uses the protocol of the developer tools. For Firefox and WebKit it uses its own additions, and for this reason it ships its own builds of these browsers.

Older tools based on classic WebDriver send a separate HTTP request for each command and cannot receive events that way. Playwright, in contrast, hears about everything as it happens.

### What happens in a click

```typescript
await page.getByRole("button", { name: "Add" }).click();
```

1. The locator is turned into a selector and searched in the page.
2. A script in the page checks that the element is visible, stable and enabled.
3. It is scrolled into view, and Playwright checks that the point is not covered.
4. The browser receives a real mouse event at this point, not a call of `click()` in JavaScript.
5. If something was not fulfilled, all of it begins again, until the time limit.

### Two worlds

Code in `page.evaluate` runs **in the page**, everything else in Node. Both have separate memories. A value must be handed over, and it is copied on the way:

```typescript
// tests/worlds.spec.ts
import { test, expect } from "@playwright/test";

test("values are copied between the worlds", async ({ page }) => {
  await page.setContent("<p>one</p><p>two</p>");
  const tag = "p";

  const count = await page.evaluate(
    (name) => document.querySelectorAll(name).length,
    tag,
  );
  expect(count).toBe(2);

  await expect(
    page.evaluate(() => document.querySelectorAll(tag).length),
  ).rejects.toThrow("tag is not defined");
});
```

The second call fails, because the variable `tag` exists only in Node. For the same reason, `console.log` inside `evaluate` appears in the console of the browser and not in your terminal, and functions or DOM elements cannot simply be returned.

### Other languages

Playwright exists for Python, Java and .NET with nearly the same methods. The runner Playwright Test belongs only to Node. In Python you use pytest with a plugin:

```python
from playwright.sync_api import Page, expect


def test_add_task(page: Page):
    page.goto("http://localhost:3000/?list=python")
    page.get_by_label("New task").fill("Buy milk")
    page.get_by_role("button", name="Add").click()
    expect(page.get_by_text("Buy milk")).to_be_visible()
```

This version works without `await`. For programs with asyncio there is a second one.

### Compared with others

| Point | Playwright | Selenium | Cypress |
|---|---|---|---|
| Runs | outside the browser, one connection | outside, HTTP commands to a driver | inside the browser, with a helper process |
| Browsers | Chromium, Firefox, WebKit | all large ones, including real Safari | Chrome family, Firefox, WebKit as an experiment |
| Languages | TypeScript, JavaScript, Python, Java, .NET | also Ruby, and more from the community | JavaScript, TypeScript |
| Waiting | built into actions and checks | written by you | built in |
| Several tabs and users | simple | possible, with switching | limited |
| Phones | emulation, experimental for Android | real devices through Appium | emulation of sizes |

WebKit in Playwright is **near** Safari but not Safari itself. For features such as Apple Pay or a certain version of iOS you need the real one.

An existing Selenium suite that works is no reason to move. If you want to move, write new tests with the new tool and replace the old ones one after the other, beginning with the unstable ones. A translation line by line would carry over the old pauses and weak locators.

### Beyond testing

The library can also be used without the runner, for creating PDF files, for pictures, or for collecting data from pages. Respect the rules of a site when you do this. And never let such a program open addresses that strangers can choose from inside your network, because it could reach internal systems.

### Exercise

A colleague writes `await page.evaluate(() => { document.querySelector("button")!.click(); })`, because "the normal click fails". What is the difference, and what do you recommend?

### Solution

The script calls the function of the element directly. It works also when the button is invisible, disabled by a layer above it, or far outside the window. No mouse events such as `mousedown` or `pointerdown` are created, so pages that react to these do something else than for a user. The test then says less about reality. I recommend reading the call log of the normal click. It names the reason, for example a banner on top, and this reason should be removed or waited for.

### Key points

- The test runs in Node, and the browser is controlled over one open connection with events in both directions.
- Real input events are created after several checks, and the whole process is repeated until the limit.
- `page.evaluate` runs in the page, and values must be handed over.
- Choose Selenium for real Safari, many languages and phones, and Playwright for new web projects.

### Questions

Question: Why does Playwright need fewer explicit waits than Selenium?
Answer: Its actions check by themselves that an element is visible, stable, enabled and not covered, and repeat this until the time limit. Its checks on locators repeat too. With Selenium, a command acts at once, and I have to write the wait for the right condition.

Question: A variable of your test is undefined inside page.evaluate. Why?
Answer: The function runs in the browser, which is another process with its own memory. It does not see the variables of the test. I pass the value as the second argument of evaluate, and it is copied into the page.

Question: Does a passing test in WebKit prove that the page works in Safari?
Answer: It makes it likely, because the engine is nearly the same. But Safari has its own parts around it, such as media formats, payment and settings of the system, and versions differ. For critical features I also test in the real Safari.

Question: Your company has 800 Selenium tests. Should you change to Playwright?
Answer: Not in one step. I would ask first what hurts, for example instability or speed, and whether better waits and data would solve it. If a change pays off, new tests are written with Playwright, and the most unstable old ones are replaced first. During this time both suites run in the build.
