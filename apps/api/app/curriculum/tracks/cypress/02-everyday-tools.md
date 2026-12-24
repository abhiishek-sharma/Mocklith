---
title: Data, network, sign-in and reusable steps
level: intermediate
---

## The command queue, then and aliases
Sooner or later everybody writes this and wonders:

```javascript
const count = cy.get("[data-cy=count]").text();     // error: text is not a function
```

To understand it, you must know when Cypress commands run.

### First write down, then do

When your test function runs, `cy.visit(...)` opens nothing. It only puts a note into a **queue**. When the function has ended, Cypress takes the notes one after the other and carries them out. A model:

```javascript
const queue = [];
const cy = {
  visit: (path) => queue.push(async () => console.log("visit", path)),
  get: (selector) => queue.push(async () => console.log("get", selector)),
  then: (body) => queue.push(async () => body()),
};

function test() {
  console.log("test begins");
  cy.visit("/");
  cy.then(() => console.log("inside then"));
  cy.get("h1");
  console.log("test ends");
}

test();
while (queue.length) await queue.shift()();
```

Output:
```text
test begins
test ends
visit /
inside then
get h1
```

So a normal `console.log` in a test runs before the first page is open. And `cy.get` cannot return the element, because the search has not happened yet. It returns an object on which you can put more commands.

### Using a value

Give a function to `.then`. It runs when its turn comes:

```javascript
cy.get("[data-cy=count]").then(($count) => {
  const before = Number.parseInt($count.text(), 10);
  cy.contains("button", "Book").click();
  cy.get("[data-cy=count]").should("have.text", `${before + 1} bookings`);
});
```

Inside of `then` you can use further `cy` commands. They are carried out before the queue goes on after it.

Commands look like promises, but they are none. They have no `catch`, they run in one row, and they can be repeated. `async` and `await` do not work with them. Mixing both leads to errors about promises and commands in one test.

### Aliases

If you need a value in several places, give it a name with `.as` and read it with `@`:

```javascript
cy.get("[data-cy=bookings]").as("list");
cy.get("@list").find("[data-cy=booking]").should("have.length", 2);

cy.get("[data-cy=user]").invoke("text").as("userName");
cy.get("@userName").should("eq", "mina");
```

For an element, the alias stores the **search**, not the found element. So `@list` is searched again when you use it, and a new drawing of the page does no harm. `.invoke("text")` calls a method of the element, and `.its("length")` reads a property. Both are queries and are repeated.

In `beforeEach` you can set aliases that all tests of the group use.

### Values from the outside

For something that is no Cypress value, use `cy.wrap`. It puts a value or a promise into the queue:

```javascript
cy.wrap({ desk: "A1" }).its("desk").should("eq", "A1");
```

### No if on the page

"If the banner is there, close it." This cannot work well:

```javascript
cy.get("body").then(($body) => {
  if ($body.find("#banner").length > 0) cy.get("#banner button").click();
});
```

The function looks **once**. If the banner comes 50 milliseconds later, the test goes on without closing it, and the next click fails. Such tests are flaky by design. Bring the page into a **known state** before the visit: set the cookie that hides the banner, or answer the request that decides about it. Then no question is left. A test that does not know what it will see does not know what it checks.

### Loops

A loop over values that you know is fine:

```javascript
for (const desk of ["A1", "A2", "B1"]) {
  it(`books desk ${desk}`, () => {
    cy.signIn("mina");
    cy.visit("/");
    cy.get("select[name=desk]").select(desk);
    // ...
  });
}
```

Loops with `while` until something appears do not work, because the condition is calculated before any command has run. Use `should`, which is the built-in loop.

`signIn` is a command of your own, which you will write in a later lesson.

### What then gives back

If the function in `then` returns a value, the next command in the chain works with it. If it returns nothing, the old value goes on, or the result of the last `cy` command inside. So you can calculate step by step: read the text, turn it into a number, and check the number with `should`. But everything after a `then` is no longer repeated from the search on. For a value that may still change, do the calculation inside a `should` function.

### Exercise

What does the console show, and in which order? `let name = "nobody"; cy.get("[data-cy=user]").then(($el) => { name = $el.text(); }); console.log(name); cy.then(() => console.log(name));` The user is `mina`.

### Solution

First `nobody`, and later `mina`. The first `console.log` runs while the test function is still writing its notes. The second stands inside the queue, after the function that sets the name. A variable is allowed as a bridge, but every use must also stand in the queue. Nesting in one `then`, or an alias, is clearer.

### Key points

- Commands are put in a queue and run after the test function has ended.
- `cy.get` returns no element. Use a value inside of `then`.
- Aliases name searches, values and requests.
- `async` and `await` do not fit Cypress commands.
- Do not decide by what is on the page. Create a known state.

### Questions

Question: Why can you not store the result of cy.get in a variable and use it on the next line?
Answer: At that moment the command is only in the queue. It runs after the test function has returned. The element exists later, so I use it in a then callback or name it with an alias.

Question: Are Cypress commands promises?
Answer: No. They look similar because they have then, but they run in one queue, can be repeated and have no catch. await does not work with them. A promise of my own can be put into the queue with cy.wrap.

Question: Why is an if that depends on the page a bad idea in a Cypress test?
Answer: The page may still be changing, so the decision depends on luck, and the test takes different ways on different days. I control the data and the state, so that I know what must appear.

Question: What does an alias of an element store?
Answer: By default the query and not the element. When I use it, Cypress searches again, so I do not hold an old element after the page was drawn anew.

## Watching and replacing network requests
After a click, the page asks the server. `cy.intercept` lets you watch such requests, wait for them, or answer them yourself.

### Watching and waiting

```javascript
cy.intercept("POST", "/api/bookings").as("book");
cy.contains("button", "Book").click();
cy.wait("@book").then(({ request, response }) => {
  expect(JSON.parse(request.body)).to.have.property("desk", "A1");
  expect(response.statusCode).to.eq(201);
});
```

Without an answer of your own, the request goes to the real server. `cy.wait("@book")` continues when the response has arrived. Our page sends its body without a JSON content type, so the test reads the text itself. If a page sets the header, `request.body` is already an object.

The order matters. Set up the intercept **before** the action that sends the request, for requests of the start page before `cy.visit`.

### Answering yourself

```javascript
it("shows a message when the server fails", () => {
  cy.signIn("mina");
  cy.intercept("GET", "/api/bookings", {
    statusCode: 500,
    body: { error: "Please try again later" },
  }).as("list");

  cy.visit("/");
  cy.wait("@list");
  cy.get("[role=alert]").should("have.text", "Please try again later");
});
```

With a third parameter, Cypress gives this answer, and the server is never asked. So you can show states that are hard to create for real: errors, empty lists, a list with 200 entries, strange texts. This is called **stubbing**.

| Field | Effect |
|---|---|
| `statusCode` | the status |
| `body` | object, text or empty |
| `fixture: "bookings.json"` | body from a file in `cypress/fixtures` |
| `headers` | response headers |
| `delay: 2000` | the answer comes later |
| `forceNetworkError: true` | as if the network had broken |

With `delay` you can check the text "Loading". Without it, the state is over before you can look.

### Which requests match?

```javascript
cy.intercept("GET", "/api/bookings*");                       // * without a slash
cy.intercept("GET", "**/api/**");                            // ** with slashes
cy.intercept({
  method: "GET",
  pathname: "/api/bookings",
  query: { day: "2026-06-01" },
});
```

An address with a query such as `?page=2` does not match `/api/bookings` without a star. If a wait fails with "no request ever occurred", compare the address in the command log with your pattern. `pathname` ignores the query, and that is often the clearest form.

If several intercepts match, the one that was defined **last** is asked first. So you can set a normal answer in `beforeEach` and another one in a single test. `{ times: 1 }` as part of the description lets an intercept work once only.

### Changing a real answer

```javascript
cy.intercept("GET", "/api/bookings", (request) => {
  request.continue((response) => {
    response.body = response.body.slice(0, 1);
  });
}).as("short");
```

The function sees the request, `request.continue` sends it on, and the inner function changes the answer. With `request.reply(...)` you answer without the server. This is powerful and makes tests hard to understand, so use it seldom.

### Several requests

Each `cy.wait("@list")` waits for the **next** one. For the second loading, wait a second time. The number of all is found with `cy.get("@list.all").should("have.length", 2)`. This shows, for example, that a search field does not send a request for each letter.

### Stub or real server?

| Question | Real server | Own answers |
|---|---|---|
| proves that the parts fit | yes | no |
| speed and stability | lower | high |
| rare states | difficult | easy |
| danger | data of other tests | answers grow old |

The danger of own answers: the real API changes, and your tests stay green. A good mixture: the main journeys, such as signing in, booking and paying, with the real server, and the variations of a page with own answers. Create fixtures from real answers and check them against the description of the API.

### What intercept does not see

It sees requests of the **page**. It does not see `cy.request`, because this command sends from Node.js and not from the page. It also does not see calls between your server and other services. For those, start the server in the test with a fake of the other service.

### Exercise

Test the button "Book" while the answer is on its way: write a test in which the server answers after one second, and check that the count is still 0 before and 1 afterwards. Which intercepts do you need?

### Solution

```javascript
it("updates the count after the answer", () => {
  cy.request("POST", "/api/reset");
  cy.signIn("mina");
  cy.visit("/");
  cy.intercept("POST", "/api/bookings", (request) => {
    request.continue((response) => response.setDelay(1000));
  }).as("book");

  cy.get("input[name=day]").type("2026-06-01");
  cy.contains("button", "Book").click();
  cy.get("[data-cy=count]").should("have.text", "0 bookings");
  cy.wait("@book");
  cy.get("[data-cy=count]").should("have.text", "1 bookings");
});
```

The real server does the work, and the answer is only held back. The list is loaded again after it, and `should` waits for this. No other intercept is needed.

### Key points

- `cy.intercept` watches requests of the page or answers them itself.
- Set it up before the action, and wait for its alias.
- `pathname` avoids surprises with queries, and the last definition is asked first.
- Own answers are quick and show rare states, but they can grow old.
- `cy.request` is not caught by intercepts.

### Questions

Question: Why is waiting for an alias better than waiting three seconds?
Answer: The wait ends exactly when the response has arrived, so the test is neither slow nor too early. In addition, I can check the request and the response. A fixed time is only a guess.

Question: cy.wait reports that no request occurred, but you see it in the browser. What can be the reason?
Answer: The intercept was set up after the request was sent, or the pattern does not match, for example because of a query or another method. It may also be a request from cy.request, which intercepts never see.

Question: What are the advantages and dangers of stubbed answers?
Answer: Tests become fast and stable, and errors or empty lists are easy to show. But the tests no longer prove that the page and the server fit. When the API changes, stubs stay the same and the tests stay green, so I keep some tests with the real server.

Question: How do you test the loading state of a page?
Answer: I hold back the answer with a delay in the intercept, check that the loading sign is visible, wait for the request, and check that the sign is gone. Without the delay, the state is usually too short to be seen.

## Creating test data by request, task and file
A test of the page "my bookings" needs bookings. You could create them through the page, but then each test clicks through three forms before it begins. Prepare data on the shortest way, and use the page only for what the test is about.

### cy.request

```javascript
beforeEach(() => {
  cy.request("POST", "/api/reset");
  cy.signIn("mina");
  cy.request("POST", "/api/bookings", { desk: "A1", day: "2026-06-01" });
  cy.visit("/");
});
```

`cy.request` sends a real HTTP request from Node.js. It does not need a page and knows no rules about foreign origins. It takes the cookies of the browser and stores new ones there, so a sign-in by request counts for the page too. A status of 400 or more makes the test fail, and that is what you want in a preparation. To check an error, switch it off:

```javascript
cy.request({
  method: "POST",
  url: "/api/login",
  body: { name: "mina", password: "wrong" },
  failOnStatusCode: false,
}).its("status").should("eq", 401);
```

### cy.task

Test code runs in the browser and cannot open files or databases. `cy.task` calls a function in the Node.js process of Cypress. You define it in the settings:

```javascript
const { defineConfig } = require("cypress");
const { createClient } = require("./test/database");

module.exports = defineConfig({
  e2e: {
    baseUrl: "http://localhost:3000",
    setupNodeEvents(on) {
      on("task", {
        async seedBookings(bookings) {
          const db = await createClient();
          await db.insert("booking", bookings);
          await db.close();
          return bookings.length;
        },
      });
    },
  },
});
```

```javascript
cy.task("seedBookings", [{ desk: "A1", day: "2026-06-01", user: "mina" }]);
```

Three rules: parameters and results must be data that fits into JSON. The task must return something, and `null` if there is nothing to say, since `undefined` counts as a mistake. And it must end by itself within a minute, so it is not for starting a server.

### Fixtures

A **fixture** is a file with data in `cypress/fixtures`:

```javascript
cy.fixture("bookings.json").then((bookings) => {
  cy.task("seedBookings", bookings);
});
cy.intercept("GET", "/api/bookings", { fixture: "bookings.json" });
```

For small data, a function is better than a file, because each test then shows what is special about it:

```javascript
const booking = (changes = {}) => ({
  desk: "A1",
  day: "2026-06-01",
  user: "mina",
  ...changes,
});

console.log(JSON.stringify([booking(), booking({ desk: "B1" })]));
```

Output:
```text
[{"desk":"A1","day":"2026-06-01","user":"mina"},{"desk":"B1","day":"2026-06-01","user":"mina"}]
```

### Clean up before, not after

It seems polite to delete the data in `afterEach`. But if you stop a run in the middle, or the browser crashes, this part never runs, and the next run starts with leftovers. So clean up **before** each test. An additional gain: after a failure, you can look at the data that the test left.

### Several runs at the same time

`POST /api/reset` deletes everything. If two machines test against the same server, one deletes the data of the other. Two ways help:

- Each run has its own server and database. This is the cleanest way, for example with containers in the build.
- Each test uses its own names: a new user or a new team, such as `user-${Date.now()}`. Then nothing must be deleted, and tests do not meet.

### Which way for which data?

| Way | Good | Watch out |
|---|---|---|
| through the page | tests the page as well | slow, breaks in many places |
| `cy.request` to the API | quick, follows the rules of the app | the API must offer it |
| `cy.task` to the database | everything is possible | can create states that the app never creates |
| own answer with `intercept` | quickest | no real server |

Prefer the API. Data that comes past the rules of the app may be impossible in reality, for example a booking without a user.

### Name what matters

If a test is about the date, show the date in the test and leave the rest to defaults. A reader should not have to open a fixture to learn why a case is special.

### Exercise

The test "cancel a booking" begins with 20 lines: sign in, fill in the form, book, check the message. Then come three lines for the cancel. It fails often, and nearly always in the first part. Rewrite its structure.

### Solution

```javascript
it("cancels a booking", () => {
  cy.request("POST", "/api/reset");
  cy.signIn("mina");
  cy.request("POST", "/api/bookings", booking({ desk: "A2" }));
  cy.visit("/");

  cy.contains("[data-cy=booking]", "A2").contains("button", "Cancel").click();

  cy.get("[data-cy=count]").should("have.text", "0 bookings");
});
```

Booking through the form has its own test. If the form is broken, one test fails and not all of them.

### Key points

- Prepare data by request or task, and use the page only for the subject of the test.
- `cy.request` shares the cookies with the browser and fails on error statuses.
- `cy.task` runs code in Node.js and must return a value.
- Clean up before a test, not after it.
- Tests that run in parallel need separate data.

### Questions

Question: Why can a Cypress test not query the database directly, and what do you do instead?
Answer: The test code runs in the browser, which has no access to files or a database. I define a task in the settings. It runs in the Node.js process of Cypress, and I call it with cy.task.

Question: What is the difference between cy.request and cy.intercept?
Answer: `cy.request` sends a request itself, from outside the page, for example to create data. `cy.intercept` watches or answers requests that the page sends. An intercept does not see requests from cy.request.

Question: Do you clean up test data before or after a test?
Answer: Before. The code after a test does not run when the run is stopped or the browser crashes. With cleaning before, each test starts in a known state, and after a failure the data is still there to look at.

Question: What is the risk of writing test data directly into the database?
Answer: It goes past the rules of the application, so I can create states that never occur, or miss a new required field. The API is slower but creates only valid data. For special cases, a task is still useful.

## Signing in once with cy.session
Nearly every test needs a signed-in user. Signing in through the form costs two seconds. With 200 tests these are more than six minutes, and each time the same is tested.

### By request

The first step: do not use the form, but the address behind it.

```javascript
cy.request("POST", "/api/login", { name: "mina", password: "secret" });
cy.visit("/");
```

The cookie of the answer lands in the browser, and the page finds it. One or two tests check the form itself, all others use this way.

### Remembering the state

`cy.session` goes one step further. It runs the sign-in once, stores cookies and browser storage under a name, and restores them at the next call:

```javascript
// cypress/support/e2e.js
Cypress.Commands.add("signIn", (name) => {
  cy.session(
    ["user", name],
    () => {
      cy.request("POST", "/api/login", { name, password: "secret" });
    },
    {
      validate() {
        cy.request("/api/me").its("body.name").should("eq", name);
      },
    },
  );
});
```

`Cypress.Commands.add` creates a command of your own, `cy.signIn("mina")`. The parts of `cy.session` are:

- the **id**, here a list with the user
- the **setup**, which runs only if there is no stored state for the id
- **validate**, which checks after restoring whether the state still works. If it fails, the setup runs again.

How it decides, as a model:

```javascript
const saved = new Map();
let logins = 0;

function session(id, setup, validate) {
  const key = JSON.stringify(id);
  if (saved.has(key) && validate(saved.get(key))) return `${key} restored`;
  saved.set(key, setup());
  return `${key} created`;
}

const signIn = (name) =>
  session(
    ["user", name],
    () => ({ name, ticket: ++logins }),
    (state) => state.ticket !== expired,
  );

let expired = null;
console.log(signIn("mina"));
console.log(signIn("mina"));
console.log(signIn("omar"));
expired = 1;
console.log(signIn("mina"));
```

Output:
```text
["user","mina"] created
["user","mina"] restored
["user","omar"] created
["user","mina"] created
```

### Three rules

1. **The id contains everything that changes the session**: user, role, tenant, language. If it is only `"login"`, a test for a member may get the session of an administrator and pass for the wrong reason.
2. **Call `cy.visit` afterwards.** With test isolation, the page is empty after `cy.session`.
3. **Do not change the session in a test that others use.** If a test signs out, the server may delete the session for all. `validate` notices this, and a new one is created. For such tests, an own user is better.

By default a session lives for one test file. With `{ cacheAcrossSpecs: true }`, all files of a run on this machine use it.

### Tokens in the browser storage

Some apps keep a token in `localStorage`. The setup can write it:

```javascript
cy.session(["user", name], () => {
  cy.request("POST", "/api/token", { name, password }).then(({ body }) => {
    window.localStorage.setItem("token", body.token);
  });
});
```

If the storage is not available for the address of your app at that moment, visit a small page of the app first and set the value there.

### Signing in at another provider

"Sign in with the company account" leads to a page of another origin. There are three ways:

- **Avoid it**: get a token from the provider by request, with a test account, and store it as above. This is quick and stable.
- **A test address** in your app that signs in a given user, switched on only in the test system.
- **Through the page** with `cy.origin`, once in the setup of the session. You must do this if the redirect itself is the subject.

Never use the account of a real person. Providers also block many quick sign-ins and show a check against robots.

### What about the password?

It does not belong into the test file. The lesson on settings shows how to pass it in.

### Looking at sessions

The command log shows for each `cy.session` whether the session was created, restored or created again. The Cypress window also has a button to delete all stored sessions.

### Exercise

You have `cy.signIn(name, role)`, and the id is `["user", name]`. The test "a member sees no delete button" is red when it runs after "an administrator deletes", and green alone. Explain it.

### Solution

Both tests use the same name, and the role is missing in the id. The second call finds the stored session of the administrator and restores it. So the page shows the button. Put the role into the id: `["user", name, role]`. In `validate`, check the role as well. In general, it is dangerous when a session decides about rights and the name of the session does not show them.

### Key points

- Sign in by request, and test the form in one or two tests only.
- `cy.session` stores cookies and storage under an id and restores them.
- The id must contain everything that makes sessions different.
- `validate` finds sessions that have ended.
- Visit a page after `cy.session`.

### Questions

Question: What can go wrong if the id of a session does not include the user or the role?
Answer: Different users share one stored session. A test for a member could get the rights of an administrator, so it passes or fails for the wrong reason, depending on the order of the tests.

Question: Why is the page blank after cy.session?
Answer: With test isolation, Cypress clears the page when it creates or restores a session, so that nothing is left over. The test must call cy.visit to load the page with the restored cookies.

Question: Why should most tests not sign in through the form?
Answer: It is slow, and if the form breaks, every test fails and hides the real state of the rest. One or two tests check the form. The others sign in by request and restore the session.

Question: How do you test an app whose sign-in is at another provider?
Answer: For most tests I get a session by request with a test account or a special address in the test system. If the redirect must be tested, one test goes through the pages with cy.origin.

## Commands of your own, helpers and TypeScript
After thirty tests, the same five lines appear everywhere. When the form changes, you repair thirty places. Give repeated steps a name.

### Three ways to share

**A plain function** is the simplest, and often enough:

```javascript
// cypress/support/booking.js
export function book({ desk = "A1", day = "2026-06-01" } = {}) {
  cy.get("#book").within(() => {
    cy.get("select[name=desk]").select(desk);
    cy.get("input[name=day]").clear();
    cy.get("input[name=day]").type(day);
    cy.contains("button", "Book").click();
  });
}
```

```javascript
import { book } from "../support/booking";

book({ desk: "A2" });
cy.contains("[data-cy=booking]", "A2").should("be.visible");
```

You see where the function comes from, the editor helps, and it needs no registration.

**A command** is added to `cy`. Use it for steps that nearly every test needs, such as `cy.signIn()`, or that continue a chain. It goes into `cypress/support/commands.js`, which `e2e.js` loads.

**A page object** collects the elements and steps of one page:

```javascript
export const deskPage = {
  rows: () => cy.get("[data-cy=booking]"),
  row: (desk) => cy.contains("[data-cy=booking]", desk),
  cancel(desk) {
    this.row(desk).contains("button", "Cancel").click();
  },
};
```

In Cypress, such objects should be small. They hold no elements, only functions that search. Do not build deep trees of classes.

### Three kinds of commands

```javascript
Cypress.Commands.add("resetData", () => {
  cy.request("POST", "/api/reset");
});

Cypress.Commands.add("cancelIn", { prevSubject: "element" }, (subject) => {
  cy.wrap(subject).contains("button", "Cancel").click();
});

Cypress.Commands.addQuery("byCy", (name) => {
  const getElements = cy.now("get", `[data-cy=${name}]`);
  return () => getElements();
});
```

- The first starts a chain: `cy.resetData()`.
- The second continues one: `cy.contains("[data-cy=booking]", "A2").cancelIn()`. `prevSubject` says that it needs an element before it.
- The third is a **query**. Commands with `add` run once, and queries with `addQuery` are repeated together with `should`. The outer function runs once, and the inner one at each attempt. It must not contain normal `cy` commands. `cy.now` gives the inner function of a built-in query.

If `byCy` were a normal command, `cy.byCy("booking").should("have.length", 3)` would still repeat, because the last inner `cy.get` does. The difference shows in longer steps, so begin with `add` and use `addQuery` if a chain does not repeat.

You can also overwrite built-in commands. Do this rarely. A new developer does not expect that `cy.visit` signs in at the same time.

### How much to hide

A test should read like a description for a person:

```javascript
it("does not book a desk twice", () => {
  cy.signIn("mina");
  cy.visit("/");
  book({ desk: "A1", day: "2026-06-01" });
  book({ desk: "A1", day: "2026-06-01" });

  cy.get("[role=alert]").should("have.text", "This desk is taken");
});
```

Hide **how** something is done, and show **what** matters. The check belongs in the test and not into the helper. A helper `bookAndCheckEverything()` hides why a test fails.

There is a hole in this test. The second booking may be clicked before the first has been answered. Since the server handles both in order, it works here. If you must be sure, wait for the row between the two calls.

### TypeScript

Cypress runs `.cy.ts` files without extra setup. Add a `tsconfig.json` in the folder `cypress` with the types:

```json
{
  "compilerOptions": {
    "target": "es2022",
    "lib": ["es2022", "dom"],
    "types": ["cypress", "node"],
    "strict": true
  },
  "include": ["**/*.ts"]
}
```

Tell TypeScript about your commands:

```typescript
declare global {
  namespace Cypress {
    interface Chainable {
      signIn(name: string): Chainable<void>;
      resetData(): Chainable<void>;
    }
  }
}

export {};
```

As with other tools, the tests run even with type errors. Check types with `npx tsc --noEmit -p cypress` in the build. There is also a set of lint rules for Cypress that finds fixed pauses, `async` tests and unsafe chains after actions.

### Finding by role

The package `@testing-library/cypress` adds queries such as `cy.findByRole("button", { name: "Book" })` and `cy.findByLabelText("Day")`. They search as people and screen readers do. If your team uses Testing Library for components, this gives one style for both.

### Order in the folders

Sort test files by topic of the app, such as `booking` and `account`, and not by developer or ticket number. Put helpers for one topic beside each other in `support`. Read through them twice a year and delete what nobody uses.

### Exercise

A helper looks like this: `function createBooking() { cy.visit("/"); cy.get("#book select").select("A1"); /* ... */ cy.wait(1000); cy.get("[data-cy=booking]").should("have.length", 1); }`. It is used in 25 tests. Name three problems.

### Solution

First, it uses the page to create data for 25 tests, which is slow. `cy.request` does it in milliseconds. Second, the fixed pause costs 25 seconds in each run. Third, it checks that exactly one booking exists, so it cannot be called twice, and the desk cannot be chosen. Better: `cy.request("POST", "/api/bookings", booking({ desk }))`, and one single test that uses the form.

### Key points

- Start with plain functions, and add commands for steps that nearly all tests need.
- `prevSubject` lets a command continue a chain, and `addQuery` creates a command that repeats.
- Hide how something is done, but keep the checks in the test.
- Declare your commands for TypeScript, and check types in the build.

### Questions

Question: When do you write a custom command, and when a function?
Answer: A command for steps that nearly all tests use or that continue a chain, such as signing in. For everything else a plain function is easier to find, to type and to change, because the import shows where it comes from.

Question: What is the difference between Commands.add and Commands.addQuery?
Answer: A command from add runs once. A query from addQuery returns a function that Cypress calls again and again until the following check passes. Queries may only look at the page and must not change anything.

Question: Are page objects a good idea in Cypress?
Answer: Small ones are, if they only collect selectors and steps of a page as functions. Large class trees hide what a test does. I never store found elements in them, because the page may be drawn again.

## Settings, environments and secrets
The same tests run on your computer, on a build server and against the test system. Addresses, times and passwords differ. They belong into the settings and not into the tests.

### The most useful settings

```javascript
const { defineConfig } = require("cypress");

module.exports = defineConfig({
  viewportWidth: 1280,
  viewportHeight: 800,
  defaultCommandTimeout: 5000,
  retries: { runMode: 1, openMode: 0 },
  e2e: {
    baseUrl: process.env.BASE_URL ?? "http://localhost:3000",
    specPattern: "cypress/e2e/**/*.cy.{js,ts}",
  },
});
```

| Setting | Meaning | Default |
|---|---|---|
| `defaultCommandTimeout` | how long queries repeat | 4 seconds |
| `pageLoadTimeout` | how long `visit` waits | 60 seconds |
| `requestTimeout` | waiting for a request to begin | 5 seconds |
| `responseTimeout` | waiting for the answer | 30 seconds |
| `viewportWidth` | width of the page | 1000 |
| `retries` | new attempts for failed tests | 0 |
| `testIsolation` | clear the browser before each test | true |
| `video` | record a film during `run` | false |

The settings run in Node.js, so `process.env` works there. In a test it does not, since a test runs in the browser.

### Which value wins

A value can be given in several places. The later one in this list wins: the default, the settings file, the environment variable such as `CYPRESS_BASE_URL`, the command line `--config baseUrl=...`, and at last the settings of a single test:

```javascript
it("shows the menu button on a phone", { viewportWidth: 375 }, () => {
  cy.visit("/");
});
```

```javascript
const layers = [
  { from: "default", timeout: 4000, width: 1000 },
  { from: "file", timeout: 5000, width: 1280 },
  { from: "command line", timeout: 10000 },
  { from: "test", width: 375 },
];

const result = {};
for (const { from, ...values } of layers) {
  for (const [name, value] of Object.entries(values)) {
    result[name] = `${value} (${from})`;
  }
}
console.log(result);
```

Output:
```text
{ timeout: '10000 (command line)', width: '375 (test)' }
```

In the Cypress window, the settings page shows each value with the place that it comes from.

### Your own values

Two kinds must be kept apart: harmless ones, such as the version of an API, and secrets, such as a password.

```javascript
module.exports = defineConfig({
  env: { password: process.env.TEST_PASSWORD },
  expose: { apiVersion: "v2" },
  e2e: { baseUrl: "http://localhost:3000" },
});
```

```javascript
const version = Cypress.expose("apiVersion");

cy.env(["password"]).then(({ password }) => {
  cy.get("input[name=password]").type(password, { log: false });
});
```

Values under `expose` can be read at once, everywhere in the browser, also by scripts of the page. So put nothing secret there. Values under `env` stay in Node.js until a test asks for exactly these names. `{ log: false }` keeps the password out of the command log, and so out of pictures and films.

> Older versions had one function for both, `Cypress.env("password")`. You will meet it in many projects. Cypress 16 removed it in favor of the two shown here.

Where does `TEST_PASSWORD` come from? On your computer from a file that is not in version control, and in the build from its secret store. Use accounts that exist only for tests and can do nothing outside of the test system.

### Several systems

```bash
BASE_URL=https://test.example.com npx cypress run --browser chrome
npx cypress run --config-file cypress.smoke.config.js
```

A second settings file is useful for a small set of tests against production, with another `specPattern` and only accounts that can read. Think about it twice: tests with `reset` must never reach a real system. Put a check at the start of the support file that stops if the address is not on a list.

### Browsers and sizes

Cypress runs in Chrome, Edge and Firefox, and in an experimental way in WebKit, the engine of Safari. Choose with `--browser firefox`. Without this option, `run` has traditionally used Electron, a browser that comes with Cypress. Name the browser that your users have, so that your results do not depend on such a default.

`cy.viewport("iphone-x")` or `cy.viewport(375, 667)` changes the size of the page. It does not turn the browser into a phone: no touch, no other engine, the same user agent.

### Exercise

A colleague sets `defaultCommandTimeout: 60000`, because "the tests were red so often". Since then the run takes 40 minutes when something is broken. Explain this and propose something better.

### Solution

Every failing check now waits for a full minute before it gives up. With 40 broken tests, these are 40 minutes. The higher limit also hides that some page is slow. Set it back to a few seconds, find the slow steps, and give only these more time with `{ timeout: 20000 }`. Often, waiting for a certain request is the right repair and no time limit at all.

### Key points

- Settings live in one file and can be overwritten from outside to inside.
- `process.env` works in the settings, not in tests.
- Harmless values go to `expose`, and secrets to `env`, read with `cy.env`.
- Hide secrets from the log with `log: false`.
- A larger time limit for everything makes failures slow and hides causes.

### Questions

Question: How do you keep a password out of Cypress tests?
Answer: It comes from the environment into the env part of the settings, and a test asks for it by name with cy.env. When typing it, I switch off the log. In the build, the value comes from the secret store, and the account exists only for tests.

Question: How do you run the same tests against another system?
Answer: The tests use short paths, and baseUrl comes from an environment variable or the command line. I also make sure that data is prepared by means that exist on that system and that destructive steps are blocked for production.

Question: Does cy.viewport test the page on a real phone?
Answer: No. It only changes the size of the page. Touch, the engine of the phone browser and its speed are not covered. It is good for checking the layout at a width, and real devices or other engines need extra tests.

## Time, dialogs, files, frames and other origins
Some parts of a page need special treatment. You will not need them daily, but you must know that a way exists. The examples in this lesson show small imagined pages, not the desk app.

### Time

`cy.clock` replaces the clock of the page, and `cy.tick` moves it:

```javascript
it("signs out after 30 minutes", () => {
  cy.clock(new Date("2026-06-01T09:00:00Z"));
  cy.visit("/");
  cy.tick(30 * 60 * 1000);
  cy.contains("Please sign in again").should("be.visible");
});
```

Call `cy.clock` **before** `cy.visit`, or the page has already started its timers with the real clock. If only the date matters and timers should go on normally, limit it: `cy.clock(new Date("2026-06-01"), ["Date"])`. Otherwise animations and waiting functions of the page stand still, and the test hangs.

### Dialogs

For `alert`, Cypress presses OK by itself, and for `confirm` too. To answer "no", or to check the text:

```javascript
cy.on("window:confirm", (text) => {
  expect(text).to.include("Cancel this booking?");
  return false;
});
```

If this function is never called, the expectation never runs. So also check the effect: the booking must still be there. Dialogs that the app draws itself are normal elements.

### Files

```javascript
cy.get("input[type=file]").selectFile("cypress/fixtures/plan.pdf");
cy.get("[data-cy=drop]").selectFile("cypress/fixtures/plan.pdf", {
  action: "drag-drop",
});
cy.get("input[type=file]").selectFile({
  contents: Cypress.Buffer.from("a,b\n1,2"),
  fileName: "small.csv",
});
```

After a download, the file lies in `cypress/downloads`. `cy.readFile("cypress/downloads/report.csv").should("contain", "A1")` waits until it is there and checks the content.

### Hover

There is no real `hover` command, because test code in a page cannot move the mouse. `.trigger("mouseover")` sends the event, which helps if a script opens the menu. If only the CSS rule `:hover` does it, nothing happens. Then click the element with `{ force: true }`, call the function behind it, or use a plugin that controls the real mouse.

### Shadow DOM

Components can hide their inside in a **shadow root**. Normal queries do not enter it. Use `cy.get("my-calendar").shadow().find("button")`, or set `includeShadowDom: true` in the settings.

### Frames

An `iframe` is a page within a page. If it has the same origin, you can reach its content by a small detour:

```javascript
cy.get("iframe#preview")
  .its("0.contentDocument.body")
  .should("not.be.empty")
  .then(cy.wrap)
  .contains("button", "Print")
  .click();
```

`its("0.contentDocument.body")` reads the first element and in it the document. The check waits until it has content, and `cy.wrap` makes a normal Cypress element out of it. For a frame of another origin, for example a payment form, the browser forbids this. Test up to that border and let the provider test its form, or answer the provider in your test system with a simple stand-in.

### New tabs

A Cypress test controls **one** tab. A link with `target="_blank"` opens a second one, which the test cannot see. What do you want to know? Usually the address:

```javascript
cy.contains("a", "Help")
  .should("have.attr", "href", "/help")
  .and("have.attr", "target", "_blank");
```

If the content matters, visit `/help` in its own test, or remove the attribute first: `.invoke("removeAttr", "target").click()`. For `window.open`, put a stand-in there: `cy.window().then((win) => cy.stub(win, "open").as("open"))` and check `cy.get("@open").should("have.been.called")`.

### Another origin

An **origin** is scheme, host and port together. If a click leads from your app to `https://login.example.org`, commands for that page stand in `cy.origin`:

```javascript
cy.contains("Sign in with the company").click();
cy.origin("https://login.example.org", { args: { user: "tester" } }, ({ user }) => {
  cy.get("#user").type(user);
  cy.contains("button", "Continue").click();
});
cy.location("pathname").should("eq", "/home");
```

The function runs in the other page and cannot see variables of your test. Everything must go through `args`. In current versions this is also needed between two subdomains, such as `www` and `login` of the same site.

Test only pages that you control. The page of a foreign company changes without notice and may block automatic visits.

### Keyboard

`.type("{esc}")`, `{downArrow}` and `{ctrl}a` send keys to an element. For moving the focus with the tab key, current versions have `cy.press`. With it you can check that a form can be used without a mouse: `cy.focused().should("have.attr", "name", "day")`.

### Exercise

The page shows "Offer ends in 10 seconds" and counts down with `setInterval`. Write the test for the last second without waiting. Which command must come first?

### Solution

```javascript
cy.clock();
cy.visit("/offer");
cy.contains("Offer ends in 10 seconds");
cy.tick(9000);
cy.contains("Offer ends in 1 seconds").should("be.visible");
cy.tick(1000);
cy.contains("The offer has ended").should("be.visible");
```

`cy.clock()` must come before the visit, so that the page starts its interval with the false clock. If the page loads the offer from the server, this is no problem, since requests do not depend on the clock.

### Key points

- `cy.clock` before the visit, then `cy.tick` moves the time.
- Browser dialogs are answered in an event, so check the effect as well.
- One test controls one tab. Check the address of links that open another.
- Commands for another origin stand in `cy.origin` and get values through `args`.
- Frames of the same origin can be reached, foreign ones cannot.

### Questions

Question: How do you test a link that opens in a new tab?
Answer: Cypress controls only one tab. I check the address and the target of the link, and test the page behind it on its own. If the way itself matters, I remove the target attribute and click, so that it opens in the same tab.

Question: Why must cy.clock be called before cy.visit?
Answer: The page starts its timers while it loads. If the clock is replaced later, these timers run on the real clock, and cy.tick has no effect on them.

Question: Why can variables of a test not be used inside of cy.origin?
Answer: The function is sent to the page of the other origin and runs there, in a separate world. Only data that is passed with the args option arrives there.

Question: How do you test a hover menu in Cypress?
Answer: If a script opens it, trigger with mouseover works. If only the CSS state does, Cypress cannot cause it with its own commands. I test the menu by keyboard focus, which must work anyway for accessibility, or use a plugin with real mouse events.
