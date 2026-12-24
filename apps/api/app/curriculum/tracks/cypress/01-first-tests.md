---
title: First tests in a real browser
level: basic
---

## Your first Cypress test
You changed the sign-in, and all small tests are green. Does the page still work for a person who opens it, types a name and presses the button? To know this, somebody must do it in a browser. **Cypress** does it for you: it opens a real browser, acts on the page like a user, checks what appears, and shows every step.

Such a test goes through the whole system, so it is called an **end to end test**. It is slower than a test of one function, but it finds mistakes between the parts.

### An app to practice on

All examples use a small app in which people book desks in an office. Create a folder with two files. The server, `server.mjs`:

```javascript
import { readFileSync } from "node:fs";
import { createServer } from "node:http";

let bookings = [];
let nextId = 1;

createServer(async (request, response) => {
  const reply = (status, body = {}, headers = {}) => {
    const type = { "content-type": "application/json" };
    response.writeHead(status, { ...type, ...headers });
    response.end(JSON.stringify(body));
  };
  let text = "";
  for await (const part of request) text += part;
  const data = text ? JSON.parse(text) : {};
  const user = /session=(\w+)/.exec(request.headers.cookie ?? "")?.[1];
  const route = `${request.method} ${request.url.replace(/\d+$/, ":id")}`;

  if (route === "GET /") {
    response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    return response.end(readFileSync("index.html"));
  }
  if (route === "POST /api/reset") {
    bookings = [];
    return reply(200);
  }
  if (route === "POST /api/login") {
    if (data.password !== "secret") return reply(401, { error: "Wrong password" });
    const cookie = `session=${data.name}; Path=/; HttpOnly`;
    return reply(200, { name: data.name }, { "set-cookie": cookie });
  }
  if (!user) return reply(401, { error: "Please sign in" });
  if (route === "GET /api/me") return reply(200, { name: user });
  if (route === "GET /api/bookings") return reply(200, bookings);
  if (route === "POST /api/bookings") {
    if (!data.day) return reply(422, { error: "Please choose a day" });
    const taken = bookings.some((b) => b.desk === data.desk && b.day === data.day);
    if (taken) return reply(409, { error: "This desk is taken" });
    bookings.push({ id: nextId++, user, desk: data.desk, day: data.day });
    return reply(201, bookings.at(-1));
  }
  if (route === "DELETE /api/bookings/:id") {
    const id = Number(request.url.split("/").at(-1));
    bookings = bookings.filter((b) => b.id !== id || b.user !== user);
    return reply(200);
  }
  reply(404, { error: "Not found" });
}).listen(3000);
```

The page, `index.html`:

```html
<!doctype html>
<html lang="en">
  <title>Desks</title>
  <h1>Desks</h1>
  <form id="login" hidden>
    <label>Name <input name="name"></label>
    <label>Password <input name="password" type="password"></label>
    <button>Sign in</button>
  </form>
  <section id="desks" hidden>
    <p data-cy="user"></p>
    <form id="book">
      <label>
        Desk <select name="desk"><option>A1<option>A2<option>B1</select>
      </label>
      <label>Day <input name="day" type="date"></label>
      <button>Book</button>
    </form>
    <ul data-cy="bookings"></ul>
    <p data-cy="count"></p>
  </section>
  <p role="alert"></p>
  <script type="module">
    const find = (selector) => document.querySelector(selector);
    async function call(method, path, body) {
      const options = { method, body: body && JSON.stringify(body) };
      const answer = await fetch(`/api/${path}`, options);
      const data = await answer.json();
      find("[role=alert]").textContent = answer.ok ? "" : data.error;
      return answer.ok ? data : null;
    }
    const values = (form) => Object.fromEntries(new FormData(form));
    function row({ id, desk, day, user }) {
      const item = document.createElement("li");
      item.dataset.cy = "booking";
      item.append(`${desk} on ${day} for ${user} `);
      const button = document.createElement("button");
      button.textContent = "Cancel";
      button.onclick = () => call("DELETE", `bookings/${id}`).then(load);
      item.append(button);
      return item;
    }
    async function load() {
      const list = await call("GET", "bookings");
      if (!list) return;
      find("[data-cy=bookings]").replaceChildren(...list.map(row));
      find("[data-cy=count]").textContent = `${list.length} bookings`;
    }
    async function start() {
      const me = await fetch("/api/me");
      find("#login").hidden = me.ok;
      find("#desks").hidden = !me.ok;
      if (!me.ok) return;
      find("[data-cy=user]").textContent = (await me.json()).name;
      await load();
    }
    const onSubmit = (selector, action) => {
      find(selector).onsubmit = async (event) => {
        event.preventDefault();
        if (await action(values(event.target))) start();
      };
    };
    onSubmit("#login", (form) => call("POST", "login", form));
    onSubmit("#book", (form) => call("POST", "bookings", form));
    start();
  </script>
</html>
```

`node server.mjs` starts it at `http://localhost:3000`. Any name works together with the password `secret`. You do not have to understand each line. Important for tests: every element has a label, a role or an attribute `data-cy`, and `POST /api/reset` deletes all bookings. A real app would have such an address only in the test system.

### Installing Cypress

```bash
npm init -y
npm install --save-dev cypress
npx cypress open
```

A window opens. Choose "E2E Testing", accept the files that it wants to create, and choose a browser. Now you have:

```text
cypress.config.js          settings
cypress/e2e/               your tests, names end in .cy.js
cypress/support/e2e.js     runs before each test file
cypress/fixtures/          files with test data
```

Enter the address of the app, so that tests can use short paths:

```javascript
const { defineConfig } = require("cypress");

module.exports = defineConfig({
  e2e: { baseUrl: "http://localhost:3000" },
});
```

### The first test

```javascript
// cypress/e2e/sign-in.cy.js
describe("sign in", () => {
  it("shows the name after signing in", () => {
    cy.visit("/");
    cy.get("input[name=name]").type("mina");
    cy.get("input[name=password]").type("secret");
    cy.contains("button", "Sign in").click();

    cy.get("[data-cy=user]").should("have.text", "mina");
    cy.get("#login").should("not.be.visible");
  });
});
```

Save the file, and it appears in the window. Click it, and watch.

- `describe` names a group, and `it` names one test.
- Everything begins with `cy`, the object with all commands.
- `cy.visit` opens a page, and `cy.get` finds elements with a CSS selector, as in `document.querySelectorAll`.
- `.type` and `.click` act on what was found.
- `.should` checks something. If it is not true, Cypress tries again for up to four seconds before it gives up.

There is no `await` and no pause. You will learn the reason in the lesson on the command queue.

### The window

On the left stands the **command log**, a list of all steps. On the right is the page. Move the mouse over a step, and the page shows its state at that moment. Click a step, and the console of the browser prints the element and more details. After each save, the test runs again. This quick loop is the strong side of Cypress.

### Two ways to run

| Command | For |
|---|---|
| `npx cypress open` | writing and searching for mistakes |
| `npx cypress run --browser chrome` | all tests without a window, as in a build |

### Each test starts empty

Before every test, Cypress clears the page, the cookies and the storage of the browser. This is **test isolation**. So the second test in a file is not signed in, although the first one was. Every test visits its page and prepares what it needs. That sounds like more work, but each test can run alone and in any order.

Cypress does not clear your **server**. Bookings of the first test are still there for the second one.

### Exercise

Write a test for a wrong password. Which text do you expect, in which element, and what must not be visible?

### Solution

```javascript
it("refuses a wrong password", () => {
  cy.visit("/");
  cy.get("input[name=name]").type("mina");
  cy.get("input[name=password]").type("wrong");
  cy.contains("button", "Sign in").click();

  cy.get("[role=alert]").should("have.text", "Wrong password");
  cy.get("#desks").should("not.be.visible");
});
```

The order of the two checks matters. `#desks` is hidden from the beginning, so this check alone would pass before the server has answered. The message proves that the answer has arrived.

### Key points

- Cypress runs tests in a real browser and shows every step.
- `cy.get` finds, `.type` and `.click` act, and `.should` checks and waits.
- `baseUrl` lets tests use short paths.
- Page, cookies and storage are cleared before each test, the server is not.

### Questions

Question: What is Cypress used for?
Answer: For tests of web applications in a real browser, either end to end through the whole app or for single components. It acts like a user, waits for the page by itself, and shows each step with the state of the page at that time.

Question: Why must each Cypress test visit its page and set up its own state?
Answer: Before each test, Cypress clears the page, cookies and storage by default. A test that relies on the one before it fails. Independent tests can also run alone, in any order and on several machines.

Question: What is the difference between cypress open and cypress run?
Answer: `open` starts a window in which I choose tests, watch them and see each step, and it repeats them after each save. `run` executes all tests without interaction, prints a report and ends with an exit code for the build.

Question: Two tests create the same booking, and the second one fails with "taken". Does test isolation not prevent this?
Answer: It clears only the browser. The booking is stored on the server. The tests must reset the data or use different data.

## Finding elements and acting on them
Half of all broken browser tests are broken because they no longer find an element, although the app works. So choose with care how you find things.

### Which selector?

| Way | Example | Judgment |
|---|---|---|
| position | `div > div:nth-child(3)` | breaks with every change of the layout |
| class | `.btn-primary` | breaks when the design changes |
| id or name | `#login`, `[name=day]` | fine if it is stable |
| test attribute | `[data-cy=count]` | stable, made for tests |
| visible text | `cy.contains("button", "Book")` | what the user sees |

Two good rules: use the **text** for things that users read, such as buttons and messages. If the text disappears, the test should fail. Use a **test attribute** for things without a stable text, such as a list or a counter.

### get, contains, find

```javascript
cy.get("[data-cy=booking]");                    // all rows
cy.get("[data-cy=booking]").first();            // the first
cy.get("[data-cy=booking]").eq(1);              // the second
cy.contains("Sign in");                         // element with this text
cy.contains("[data-cy=booking]", "A2");         // the row that contains A2
cy.contains("[data-cy=booking]", "A2").find("button");
cy.contains("label", "Day").find("input");
```

`cy.get` always searches the **whole page**, also in a chain. To search inside of an element, use `.find`. This mistake is common: `cy.get("form").get("button")` finds all buttons of the page.

`cy.contains` finds the deepest element with the text, and only the first one. With a selector in front, it gives you the matching outer element. That is the best way to say "the button in the row of Omar".

`.within` limits a whole group of commands to one part of the page:

```javascript
cy.get("#book").within(() => {
  cy.get("select").select("A2");
  cy.get("input[type=date]").type("2026-06-01");
  cy.contains("button", "Book").click();
});
```

### The actions

| Command | Effect |
|---|---|
| `.click()`, `.dblclick()`, `.rightclick()` | mouse |
| `.type("text")` | writes, letter by letter |
| `.type("pen{enter}")` | special keys in braces |
| `.clear()` | empties a field |
| `.check()`, `.uncheck()` | boxes and radio buttons |
| `.select("A2")` | an option by its text or value |
| `.selectFile("cypress/fixtures/plan.pdf")` | chooses a file |
| `.focus()`, `.blur()` | moves the focus |
| `.scrollIntoView()` | scrolls to the element |
| `.trigger("mouseover")` | sends any event |

`.type` adds to the present content, so call `.clear()` first if a field is not empty. For a date field, write the date as `2026-06-01`, whatever the browser shows.

### Can a user really click it?

Before each action, Cypress checks whether a person could do it. The element must be visible, it must not be disabled, it must stand still, and nothing may cover it. Cypress scrolls to it and tries for four seconds. The model shows the idea:

```javascript
function problem(element, previous) {
  if (!element.visible) return "is not visible";
  if (element.disabled) return "is disabled";
  if (element.y !== previous?.y) return "is still moving";
  if (element.coveredBy) return `is covered by ${element.coveredBy}`;
  return null;
}

const states = [
  { visible: false, y: 0 },
  { visible: true, y: 10, disabled: true },
  { visible: true, y: 40, disabled: false },
  { visible: true, y: 40, disabled: false },
];
states.forEach((state, index) => {
  console.log(index, problem(state, states[index - 1]) ?? "click now");
});
```

Output:
```text
0 is not visible
1 is disabled
2 is still moving
3 click now
```

With `.click({ force: true })` you skip all checks. Do this only if you know the reason. If a banner covers the button, real users cannot press it either, and `force` hides exactly the mistake that the test should find.

### Several elements

If `cy.get` finds five buttons, `.click()` fails, since it wants to know which one. Use `.first()`, `.eq(2)` or a better selector. `{ multiple: true }` clicks all, one after the other.

### Selectors as an agreement

Agree in the team on one attribute, such as `data-cy` or `data-testid`, and on names in lower case with hyphens. Give the attribute to lists, rows, counters and fields that several tests need, not to every element. When a developer changes the page, the attribute is a visible sign: a test depends on this. Do not build the names from ids of the database, since those change with the data.

If you cannot change the page, look for what is most stable: the `name` of a field, the `href` of a link, the role of an area.

### Exercise

Three bookings exist, for A1, A2 and B1. Write the commands that cancel the one for A2, and check that A1 and B1 remain. Do not use a position.

### Solution

```javascript
cy.contains("[data-cy=booking]", "A2").contains("button", "Cancel").click();

cy.get("[data-cy=booking]").should("have.length", 2);
cy.contains("[data-cy=booking]", "A2").should("not.exist");
```

`.eq(1)` would work only as long as the order stays. The text says which booking is meant. In a chain, `.contains` searches inside of the element before it.

### Key points

- Find by text what users read, and by `data-cy` what has no stable text.
- `cy.get` searches the whole page, and `.find` searches inside.
- `cy.contains(selector, text)` finds the row that holds a text.
- Cypress acts only on elements that are visible, enabled, still and not covered.
- `force: true` switches off the checks that find real defects.

### Questions

Question: Which selectors do you prefer in Cypress tests, and why?
Answer: Texts for things that users read, and data attributes made for tests for the rest. Classes and positions change with the design although nothing is broken, so tests with them fail without a reason.

Question: What is the difference between cy.get(...).get(...) and cy.get(...).find(...)?
Answer: `get` always starts at the root of the page, even in a chain, so the first part has no effect. `find` searches inside the elements that the command before it gave.

Question: What does Cypress check before it clicks?
Answer: That the element is attached, visible, not disabled, not moving and not covered by another one, after scrolling to it. It repeats the checks until they pass or the time limit ends. So a click works only if a user could do it.

Question: A click fails because a cookie banner covers the button. Is force: true the right answer?
Answer: No. A user has the same problem. I accept or close the banner in the preparation of the test, or set the cookie that prevents it. Force would hide real layout mistakes from then on.

## Checks that try again
A page loads its data after it appears. If a test looked at once, it would see nothing. Old tests solved this with fixed pauses, and they were slow and still failed on bad days. Cypress repeats instead.

### should

```javascript
cy.get("[data-cy=booking]").should("have.length", 3);
```

Cypress finds the rows and checks the number. If there are zero, it searches **again** and checks again, every few milliseconds, until there are three or four seconds have passed. When the data arrives after 200 milliseconds, the test goes on after 200 milliseconds.

The core of it is a loop:

```javascript
async function retry(query, check, limit = 4000) {
  const end = Date.now() + limit;
  for (let attempt = 1; ; attempt++) {
    try {
      check(query());
      return attempt > 1 ? "passed after waiting" : "passed at once";
    } catch (error) {
      if (Date.now() > end) return `failed: ${error.message}`;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  }
}

let rows = [];
setTimeout(() => (rows = ["A1", "A2", "B1"]), 60);
const hasLength = (wanted) => (list) => {
  if (list.length !== wanted) throw new Error(`${list.length} is not ${wanted}`);
};
console.log(await retry(() => rows, hasLength(3)));
console.log(await retry(() => rows, hasLength(3)));
console.log(await retry(() => rows, hasLength(9), 50));
```

Output:
```text
passed after waiting
passed at once
failed: 3 is not 9
```

Even without `.should`, `cy.get` waits until at least one element exists. This is a hidden check.

### What is repeated, and what is not

Cypress knows three kinds of commands:

- **Queries** only look: `get`, `contains`, `find`, `first`, `its`, `url`. They are repeated, all queries of a chain together.
- **Checks**: `should` and `and`. They cause the repetition.
- **Actions**: `click`, `type`, `request`, `visit`. They run **once**, because a second click could buy a second ticket.

So this chain has a weak point:

```javascript
cy.get("[data-cy=booking]").first().click().should("have.class", "open");
```

After the click, only the check repeats, with the element from before. If the app draws the row again, that element is no longer part of the page. End the chain after an action and begin a new one:

```javascript
cy.get("[data-cy=booking]").first().click();
cy.get("[data-cy=booking]").first().should("have.class", "open");
```

### The words

| Check | True if |
|---|---|
| `"exist"`, `"not.exist"` | it is in the page or not |
| `"be.visible"`, `"not.be.visible"` | a person can see it or not |
| `"have.length", 3` | this many elements |
| `"have.text", "3 bookings"` | exactly this text |
| `"contain", "3"` | the text contains it |
| `"have.value", "A2"` | the value of a field |
| `"be.disabled"`, `"be.checked"` | the state |
| `"have.attr", "href", "/help"` | an attribute |
| `"have.class", "active"` | a class |

`.and` continues with a further check of the same element:

```javascript
cy.get("[role=alert]").should("be.visible").and("contain", "taken");
cy.url().should("include", "/desks");
cy.title().should("eq", "Desks");
```

A hidden element exists in the page but is not visible. `not.exist` and `not.be.visible` are different questions.

### Own checks

For anything else, give `should` a function. It is repeated until it throws no error:

```javascript
cy.get("[data-cy=booking]").should(($rows) => {
  const texts = $rows.toArray().map((row) => row.innerText);
  expect(texts).to.have.length(2);
  expect(texts[0]).to.include("A1");
});
```

`$rows` is a jQuery object, a list of elements with helper methods. The function runs many times, so it must only look. Put no `cy` commands and no changes inside.

### Checks for absence

"The error is not there" is true at the very beginning, before anything has happened. Such a check passes at once and proves nothing. First check something that shows the end of the action, and then the absence:

```javascript
cy.contains("button", "Book").click();
cy.get("[data-cy=count]").should("have.text", "1 bookings");
cy.get("[role=alert]").should("have.text", "");
```

### More time

If one step is really slow, give only this step more: `cy.get("[data-cy=report]", { timeout: 20000 })`. The setting `defaultCommandTimeout` changes it for all, which also makes every failure slower.

`cy.wait(3000)` stops for three seconds, always. On a good day it wastes time, and on a bad day it is too short. Use it only to look for a mistake, never in a finished test.

### Where the message comes from

When time is over, the message shows the last attempt: what was expected and what was found. So precise checks also give precise messages.

### Exercise

After booking, this test fails now and then: `cy.contains("button", "Book").click(); cy.get("[data-cy=booking]").then(($rows) => { expect($rows).to.have.length(3); });`. Two bookings existed before. Explain and repair it.

### Solution

`cy.get` waits only until **at least one** row exists. The two old rows are there at once. The function in `then` runs one time, sees two rows and fails, if the third has not arrived. Write `cy.get("[data-cy=booking]").should("have.length", 3)`. Now search and check repeat together.

### Key points

- `should` repeats the query and the check until it passes or time is over.
- Queries and checks are repeated, and actions run once.
- Start a new chain after an action.
- `then` runs once and does not wait for a condition.
- Prove that something has happened before you check that something is absent.

### Questions

Question: Why does Cypress repeat a check but not a click?
Answer: Looking at the page changes nothing, so it can be repeated safely. A click can submit a form or buy something, so a repeat could do it twice. Therefore, actions wait until the element is ready and then run once.

Question: What is the difference between then and should with a function?
Answer: `should` runs the function again and again until its expectations pass or the time limit ends. `then` runs it once with the present value. For checks I use should, and for using a value I use then.

Question: Why is cy.wait(3000) bad practice?
Answer: It always costs three seconds, and on a slow machine it can still be too short. A check with should, or waiting for a certain request, continues exactly when the condition is true.

Question: A test checks that an error message does not exist and always passes, even with a broken page. Why?
Answer: At the moment of the check, nothing has happened yet, so the message is absent anyway. I first wait for a sign that the action is finished and check the absence after that.
