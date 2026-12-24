---
title: Component tests, inner workings and the build
level: advanced
---

## Testing single components in the browser
A date field has twenty special cases: past days, holidays, a wrong format. To test them through the whole app, you would need the server, a sign-in and a page. With **component testing**, Cypress shows only this one component, in a real browser, without your app around it.

### Setting it up

Choose "Component Testing" in the Cypress window. It recognizes the framework (React, Vue, Angular, Svelte) and the build tool, and writes the settings:

```javascript
const { defineConfig } = require("cypress");

module.exports = defineConfig({
  component: {
    devServer: { framework: "react", bundler: "vite" },
  },
});
```

The support file for components registers a command `cy.mount`. Tests stand beside the component and end in `.cy.jsx` or `.cy.tsx`.

### A component and its tests

```jsx
// Quantity.jsx
import { useState } from "react";

export function Quantity({ max, onChange }) {
  const [count, setCount] = useState(1);
  const change = (next) => {
    setCount(next);
    onChange(next);
  };
  return (
    <div>
      <button disabled={count === 1} onClick={() => change(count - 1)}>
        Less
      </button>
      <output>{count}</output>
      <button disabled={count === max} onClick={() => change(count + 1)}>
        More
      </button>
    </div>
  );
}
```

```jsx
// Quantity.cy.jsx
import { Quantity } from "./Quantity";

describe("Quantity", () => {
  it("reports each change", () => {
    const onChange = cy.stub().as("onChange");
    cy.mount(<Quantity max={3} onChange={onChange} />);

    cy.contains("button", "More").click();

    cy.get("output").should("have.text", "2");
    cy.get("@onChange").should("have.been.calledOnceWith", 2);
  });

  it("stops at the maximum", () => {
    cy.mount(<Quantity max={2} onChange={() => {}} />);

    cy.contains("button", "More").click();

    cy.contains("button", "More").should("be.disabled");
    cy.contains("button", "Less").should("not.be.disabled");
  });
});
```

There is no `cy.visit`. `cy.mount` draws the component into an empty page. `cy.stub()` creates a function that records its calls, and with an alias you can check it with `should`. All other commands work as you know them.

### What a component needs around it

A component that uses a router, a store or a translation needs these around it. Do not repeat this in each test. Extend `mount` in the support file:

```jsx
// cypress/support/component.jsx
import { mount } from "cypress/react";
import { MemoryRouter } from "react-router";
import "../../src/styles.css";

Cypress.Commands.add("mount", (component, { route = "/", ...options } = {}) => {
  const wrapped = (
    <MemoryRouter initialEntries={[route]}>{component}</MemoryRouter>
  );
  return mount(wrapped, options);
});
```

Do not forget the style sheet. Without it, the component looks different from the app, and checks of visibility and size say nothing.

### Requests

If the component loads data, use `cy.intercept` as in end to end tests. There is no server here, so every request needs an answer of your own.

### Compared with jsdom

You know from other courses that tools such as Vitest or Jest can test components in Node.js with a simulated page.

| Question | Cypress component test | jsdom |
|---|---|---|
| real layout, size, covering | yes | no |
| styles and `:hover` rules | real browser | hardly |
| speed of one test | slower | faster |
| finding a mistake | you see the component | text output |
| many small rules | not ideal | good |

A sensible split: rules in plain functions, simple components in jsdom, and components with layout, dragging, focus or canvas in a real browser. Do not test the same thing at all levels.

### What component tests do not show

They do not show whether the parts fit together, whether the server answers as you think, and whether the page passes the right values to the component. For these you still need a few end to end tests.

### Checking size and layout

Since the browser is real, you can ask questions that jsdom cannot answer. Change the size with `cy.viewport(320, 600)` and check that a button is still visible. Read the measured width of an element with `.invoke("outerWidth")`, and check that a long text does not make a card wider than its place. Test with a very long name, with no picture, and with a text in another language, which can be half as long again.

### Running them

`npx cypress run --component` runs all component tests without a window. They need no started app, so they fit well at the beginning of a build, before the slower end to end tests. Give both kinds their own step, so that a failure shows at once which level is broken.

### Exercise

`Quantity` should start at 1, but the page may pass a start value `initial`. Which tests do you write as component tests, and which question remains for an end to end test?

### Solution

Component tests: without `initial` it shows 1. With `initial={3}` and `max={5}` it shows 3, and both buttons work. With `initial={5}` and `max={5}`, "More" is disabled. A start value above the maximum needs a decision, so ask what should happen. The question for the whole app: does the cart page pass the stored number as `initial`? One end to end test with a cart of 3 pieces, and a check of the shown number, answers it.

### Key points

- `cy.mount` shows one component in a real browser without the app.
- Stubs record calls, and an alias lets you check them.
- Put router, store and styles into your own `mount` command.
- Every request needs an own answer, since no server is there.
- Component tests do not replace the few tests through the whole app.

### Questions

Question: What is the difference between component tests and end to end tests in Cypress?
Answer: A component test mounts a single component in the browser, with properties from the test and without a server. An end to end test visits the running app and goes through all parts. The first is faster and good for special cases, the second proves that the parts work together.

Question: When do you prefer a Cypress component test to a test with jsdom?
Answer: When the result depends on the browser: layout, visibility, scrolling, focus or styles. jsdom does not calculate sizes. For pure logic and simple output, jsdom or a plain function test is faster.

Question: A component looks right in the app but wrong in its component test. What do you check?
Answer: Whether the global styles, fonts and providers such as a theme are loaded in the support file. The test shows the component without everything that the app normally adds.

## How Cypress works inside, and where its limits are
Most tools for browsers send commands from outside: "click there", "tell me the text". Cypress was built in another way. Nearly all strengths and limits follow from this one decision.

### Three parts

```text
Node.js process of Cypress      settings, tasks, files, starts the browser
        |  proxy: all traffic of the browser goes through it
Browser window
   +-- Cypress app              command log, runs your test code
   +-- frame                    your application
```

1. Your **test code runs in the browser**, in the same tab as the app, in a frame beside it. Therefore a test can look directly at `window` and `document` of the app.
2. A **Node.js process** in the background does what a browser must not do: files, tasks, `cy.request`, pictures.
3. A **proxy** stands between browser and network. It adds a small script to your page and makes much of the control possible. For `cy.intercept`, current versions use the native network functions of Chrome-like browsers, and the proxy way elsewhere.

For some actions Cypress uses the automation interface of the browser as well, for example for cookies and pictures.

### What this gives you

- **Direct access.** `cy.window().its("store")` reads an object of your app. `cy.stub(win, "print")` replaces a function of the page.
- **Quick feedback.** No command has to travel to another program.
- **Pictures of the past.** Cypress keeps a copy of the page for each step, so you can go back in the command log.
- **Control of time and network** in the same place as the test.

### What this costs

- **One tab.** A test cannot work in two tabs or windows.
- **One user at a time.** For a chat between two people you need another idea: the second person acts by `cy.request` or `cy.task`.
- **Rules about origins.** The browser forbids code of one origin to touch pages of another. Hence `cy.origin`.
- **Events are made by script.** Clicks and keys of Cypress are created in JavaScript. The browser marks them as not trusted. A few functions, such as full screen, the clipboard or the native `:hover`, demand a real action by a person.
- **JavaScript or TypeScript only.**
- **A command is not a value**, since the queue runs later.

### The order of things

What happens when a test file runs?

1. The bundler joins your test file and its imports into one script.
2. The support file runs, then the test file. All `describe` functions run, and tests are collected.
3. For each test: the browser is cleared, the hooks and the test function fill the queue, and the queue is worked off.
4. An uncaught error of the **app** also fails the test.

The last point surprises many. If a script of the page throws an error that nobody catches, Cypress ends the test with it. That is good, because the error is real. If a foreign script causes it and you cannot change it, ignore only this one:

```javascript
Cypress.on("uncaught:exception", (error) => {
  if (error.message.includes("ResizeObserver loop")) return false;
});
```

Returning `false` for every error would hide the most valuable messages.

### How the repetition works in a chain

`cy.get("ul").find("li").should("have.length", 3)` has two queries and one check. If the check fails, Cypress starts again at the **first query after the last action**. So even a new `ul` is found. The model:

```javascript
function runChain(steps, page) {
  const start = steps.findLastIndex((step) => step.kind === "action") + 1;
  for (let attempt = 1; attempt <= 5; attempt++) {
    let subject = page;
    let ok = true;
    for (const step of steps.slice(start)) {
      if (step.kind === "query") subject = step.run(subject);
      else ok &&= step.run(subject);
    }
    if (ok) return `passed at attempt ${attempt}, started at step ${start}`;
    page.tick();
  }
  return "failed";
}

const page = { items: [], tick() { this.items = [...this.items, "li"]; } };
const chain = [
  { kind: "action", run: () => {} },
  { kind: "query", run: (root) => root.items },
  { kind: "check", run: (items) => items.length === 3 },
];
console.log(runChain(chain, page));
```

Output:
```text
passed at attempt 4, started at step 1
```

The action at step 0 is not repeated. That is the reason for the advice to begin a new chain after an action.

### Cypress, Playwright or Selenium?

| Question | Cypress | Playwright | Selenium |
|---|---|---|---|
| test code runs | in the browser | outside | outside |
| languages | JavaScript, TypeScript | several | many |
| tabs and several users | limited | yes | yes |
| parallel on one machine | not built in | yes | with a grid or runner |
| WebKit | experimental | yes | Safari itself |
| looking at a run | very good, live | very good, trace | depends on tools |

Choose Cypress if your team writes JavaScript, the app lives in one tab, and people like to watch their tests while they develop. If you need several tabs or users, WebKit, or many parallel tests on one machine without a service, Playwright fits better. Selenium is strong with other languages, old browsers and real devices.

### Exercise

A test should check a chat: Mina writes, and Omar sees the message. A colleague wants two browser windows. How do you solve it with Cypress?

### Solution

The page shows Omar. Mina is played by a request: `cy.request("POST", "/api/messages", { from: "mina", text: "Hello" })`, or by a task that opens a WebSocket if the app needs one. Then check that the text appears in Omar's page. A second test shows Mina's page and checks that her message is sent. Together they cover both sides. If the task is really about two live pages at the same time, use a tool that controls several.

### Key points

- Test code runs in the browser beside the app, and a Node.js process helps in the background.
- This gives direct access and a clear view of each step.
- It also limits a test to one tab and demands `cy.origin` for other origins.
- Uncaught errors of the app fail the test, and that is useful.
- Choose the tool by your needs, not by fashion.

### Questions

Question: How does the architecture of Cypress differ from Selenium?
Answer: Selenium sends commands from outside to the browser through a driver. In Cypress, the test code runs in the browser next to the app, with a Node.js process for files, tasks and network. So it can reach the objects of the app directly, but is bound to one tab and to the rules of the browser.

Question: Why can Cypress not control two tabs?
Answer: The test code lives inside one tab, next to the application. It has no way to control another tab. I test the target of the link, or play the second user by requests.

Question: A test fails with an error from the application, although all checks would pass. Is that right?
Answer: Yes. Cypress fails a test on uncaught errors of the page, since a user would be affected too. I repair the error. Only for known foreign scripts do I ignore this one message, never all.

Question: Name a case in which you would choose Playwright over Cypress.
Answer: When the app uses several tabs or needs two users with separate sessions in one test, when WebKit must be covered, or when many tests should run in parallel on one machine without an outside service.

## Finding failures and curing flaky tests
A test is red. Is the app broken, or the test? Good tools for looking answer this in minutes. And a test that is sometimes red needs a cure, not a new attempt.

### Looking at a failure

1. **Read the message.** "Timed out retrying after 4000ms: Expected to find element: `[data-cy=count]`, but never found it" says exactly what was missing.
2. **Go through the command log.** Click the steps. In which one does the page look different from what you expected? Is there a request with status 500, or none?
3. **Look at the picture.** On failure, `cypress run` stores a picture in `cypress/screenshots`. With `video: true` it also records a film.
4. **Open the developer tools** in the Cypress window. The console shows the element of the step that you click.

Commands for searching:

```javascript
cy.get("[data-cy=booking]").debug();     // stops, the element is in the console
cy.pause();                              // stops, then go on step by step
cy.get("[data-cy=count]").then(console.log);
cy.log("now the second booking");
```

`it.only` runs a single test of a file. A plain `debugger` in the test stops while the queue is being filled, long before the page acts. It must stand inside a `then`.

### The usual reasons for flaky tests

| Reason | Example | Repair |
|---|---|---|
| fixed pause | `cy.wait(1000)` | wait for a request or a state |
| check runs once | `then` with `expect` | `should` with a function |
| click too early | the button is there, its script is not | see below |
| chain after an action | `.click().should(...)` | new chain |
| shared data | the user "test" in all files | own data for each test |
| order of tests | the second needs the first | independent tests |
| animation | the element moves | switch off animations in tests |
| real time | "today" at midnight | `cy.clock` |

### The click that does nothing

This one is the hardest. The server sends finished HTML, and the button is visible. The script that gives it a function is still loading. Cypress clicks, and nothing happens. Since actions are not repeated, the test waits in vain.

The model shows the timing:

```javascript
function clickAt(time, scriptReady) {
  const handled = time >= scriptReady;
  return `click at ${time} ms: ${handled ? "form is sent" : "nothing happens"}`;
}

const scriptReady = 180;
console.log(clickAt(120, scriptReady));
console.log(clickAt(200, scriptReady));
```

Output:
```text
click at 120 ms: nothing happens
click at 200 ms: form is sent
```

Real users with slow phones have the same problem, so the best repair is in the app: the button is disabled until the script is ready. Cypress then waits by itself. If this is not possible, wait for a sign that the page is ready, such as an attribute on `body` or a request that the script sends at the start.

### Measuring instead of guessing

Run the test many times. A loop is enough:

```javascript
for (let run = 1; run <= 20; run++) {
  it(`books a desk, run ${run}`, () => {
    // the flaky test
  });
}
```

If it fails in 2 of 20 runs, you have a base for comparison. Make the machine slower too: with a delay in `cy.intercept`, or with the slow-down for the processor in the developer tools. After the repair, 50 runs must be green.

### Retries

```javascript
retries: { runMode: 2, openMode: 0 },
```

A failed test is repeated up to two times in the build. If it passes then, the run is green, and the report marks the test. This prevents that a single hiccup stops a release. But it hides mistakes. A test that needs a second attempt in one of ten runs may show a real race in your app.

So use retries together with a rule: every test that needed one appears in a list, and somebody looks at the list each week. Tests that stay unstable leave the main run until they are repaired.

### Speed of a suite

- Sign in by session, and prepare data by request.
- Do not open the same page in ten tests that check one line each. Several checks in one test are fine here, unlike in unit tests, because loading a page is expensive.
- Test variations with own answers, or as component tests.
- Look at the slowest files first.

### Exercise

The test fails in the build in 1 of 10 runs, and never on your computer: visit the page, type "A2" into a filter field, check for one row. In the picture, the field is empty and all rows are shown. What do you suspect?

### Solution

The text was typed and then disappeared. Probably the page was drawn again after the data had arrived, or the script of the page started late and set the field to its first value. On your quick computer, this happens before typing. In the build it happens during or after it. Wait for the loaded state first: `cy.wait("@list")` and `cy.get("[data-cy=booking]").should("have.length", 3)`, and then type. Also ask whether the app should keep the text, since a user who types early loses it as well.

### Key points

- Read the message, then the command log, then the picture.
- `cy.pause` and `debug` stop the queue. A plain `debugger` does not do what you expect.
- Most flaky tests come from fixed pauses, checks that run once, and shared data.
- A click before the script is ready does nothing, and it is a problem of the app too.
- Retries are a bandage and need a list of the affected tests.

### Questions

Question: How do you search for the cause of a test that fails only in the build?
Answer: I look at the picture, the film and the command log of the failed run and compare them with a good one. Then I make my machine slower, run the test many times, and check for shared data and missing waits. Usually the slower machine only shows a race that was always there.

Question: What do you think of automatic retries?
Answer: They keep a build usable, but they hide problems. I allow one or two in the build, record every test that needed them, and repair these. A test that fails now and then may show a real race in the app.

Question: A click is reported as successful, but the page does not react. What can be the reason?
Answer: The element was visible, but its event handler was not yet attached, for example while a server-rendered page becomes active. Cypress does not repeat actions. The button should be disabled until the script is ready, or the test waits for a sign of readiness.

Question: Is it fine to have several expectations in one end to end test?
Answer: Yes. Loading a page and signing in are expensive, so I check everything that belongs to one step of the user. I still keep one topic for each test, so that the name explains a failure.

## Running on the build server
Tests help only if they run without being asked. In the build, there is no window, the machine is slower, and the app must be started first.

### The three steps

1. Build and start the app.
2. Wait until it answers.
3. Run Cypress and keep the evidence.

```bash
npx start-server-and-test "npm start" http://localhost:3000 \
  "npx cypress run --browser chrome"
```

The small package `start-server-and-test` does all three: it starts the server, waits for the address, runs the command and stops the server. The exit code of Cypress is 0 if everything passed, and another number if not.

A job for a build service:

```yaml
name: browser tests
on: [pull_request]
jobs:
  cypress:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - run: npm ci
      - run: npm run build
      - run: >-
          npx start-server-and-test "npm start" http://localhost:3000
          "npx cypress run --browser chrome"
        env:
          TEST_PASSWORD: ${{ secrets.TEST_PASSWORD }}
      - uses: actions/upload-artifact@v4
        if: failure()
        with:
          name: cypress-evidence
          path: cypress/screenshots
```

- Test the **built** version, not the development server. It is faster, and it is what users get.
- `if: failure()` keeps the pictures only when they are needed. Without them, you guess.
- The Cypress program is about half a gigabyte and lies in a folder of its own, outside of `node_modules`. Keep this folder between runs, or use the ready-made Docker images `cypress/included` or `cypress/browsers`, which also contain the libraries of the browsers.
- In containers, Chrome needs enough shared memory. If it crashes, start the container with `--ipc=host` or a larger `--shm-size`.

### Spreading the work

`cypress run` takes one test file after the other. A run of 40 minutes becomes 10 with four machines, if you divide the files. There are two ways.

**With the service of Cypress**: `npx cypress run --record --parallel`. The service knows how long each file took last time and gives the next file to a free machine. It also stores results and offers a replay of failed tests. It costs money above a certain use, and data goes to an outside company.

**By yourself**: give each machine its part of the files.

```javascript
function split(files, machines) {
  const parts = Array.from({ length: machines }, () => ({ total: 0, files: [] }));
  const byTime = [...files].sort((a, b) => b.seconds - a.seconds);
  for (const { name, seconds } of byTime) {
    const part = parts.reduce((a, b) => (b.total < a.total ? b : a));
    part.files.push(name);
    part.total += seconds;
  }
  return parts;
}

const files = [
  { name: "checkout", seconds: 240 },
  { name: "search", seconds: 100 },
  { name: "account", seconds: 90 },
  { name: "admin", seconds: 80 },
  { name: "help", seconds: 20 },
];
for (const { total, files: names } of split(files, 2)) {
  console.log(total, names.join(","));
}
```

Output:
```text
260 checkout,help
270 search,account,admin
```

The longest file sets the limit. A single file is never divided, so split long ones. The names go to `--spec "cypress/e2e/search.cy.js,cypress/e2e/account.cy.js"`.

Machines that run at the same time must not share data. The best is a server and database of its own for each.

### Reports

By default, results stand in the terminal. For the build system, use the format JUnit:

```bash
npx cypress run --reporter junit \
  --reporter-options "mochaFile=results/[hash].xml"
```

`[hash]` is important. Cypress writes a report for each test file, and without different names each one would overwrite the last.

### Which tests, and when?

- **For each change**: the main journeys and the tests of the affected area, at most ten minutes.
- **After merging, or at night**: everything, also in Firefox.
- **After a release**: three to five tests that only read, against the real system.

If the run takes longer than people are willing to wait, they find ways around it.

### Keeping secrets

Passwords come from the secret store of the build. Pictures and films can show personal data or tokens, so use invented data and limit who can open the evidence and for how long. A change from a stranger's copy of the repository must not get the secrets.

### Exercise

The run in the build sometimes ends with "Cypress could not verify that this server is running", in one of five runs. The script is `npm start & npx cypress run`. Explain it and correct it.

### Solution

The `&` starts the server in the background, and Cypress begins at once. If the server needs longer than Cypress is willing to wait, the run stops. Wait explicitly, with `start-server-and-test` or a loop with `curl`. In addition, the first version never stops the server and loses its messages, so write its output to a file and keep it. If the server crashed at the start, you can then see why.

### Key points

- Start the built app, wait for it, and then run Cypress.
- Keep pictures of failures as evidence.
- Files are the smallest unit for spreading the work, so split long ones.
- Machines in parallel need separate data.
- Give each report file its own name.

### Questions

Question: How do you run Cypress tests in a build?
Answer: The job installs the packages, builds and starts the app, waits until it answers, and runs cypress run in a named browser. Pictures of failures and a JUnit report are stored. The exit code decides about the build, and passwords come from the secret store.

Question: The suite takes 40 minutes. How do you make it faster?
Answer: First I remove waste: sign in by session, prepare data by request, drop fixed pauses and doubles, and move variations to component tests. Then I spread the files over several machines with separate data and split the longest files.

Question: Why should tests run against the built app and not the development server?
Answer: The build is what users get, with minified code and production settings. The development server compiles on the first request, which is slow and causes time limits, and it can hide mistakes that appear only in the build.
