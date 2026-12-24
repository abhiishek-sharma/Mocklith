---
title: Project and interview preparation
level: advanced
---

## Project: a suite for the desk app
You now build a complete suite for the practice app. It should be small, quick and stable, and it should find the mistakes that matter.

### Step 1: what may never break?

Before writing, ask what would really hurt the users:

1. A person can sign in and sees the own name.
2. A person can book a desk, and it is still there after a reload.
3. A desk cannot be booked twice for a day.
4. A person can cancel the own booking.
5. If the server fails, the page says so.

Everything else, such as all kinds of wrong dates, belongs to cheaper tests of functions or components. Five journeys are a good start.

### Step 2: settings and support

```javascript
// cypress/support/e2e.js
Cypress.Commands.add("signIn", (name = "mina") => {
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

beforeEach(() => {
  const address = Cypress.config("baseUrl");
  expect(address, "test system only").to.match(/localhost|test\./);
  cy.request("POST", "/api/reset");
});
```

A `beforeEach` in the support file runs before every test of all files. The first line refuses to delete data on an unknown system. The password of this practice app is no secret. In a real project it would come from `cy.env`.

### Step 3: small helpers

```javascript
// cypress/support/desks.js
export const DAY = "2026-06-01";

export const addBooking = (desk, day = DAY) =>
  cy.request("POST", "/api/bookings", { desk, day });

export function fillBooking(desk, day = DAY) {
  cy.get("select[name=desk]").select(desk);
  cy.get("input[name=day]").clear();
  cy.get("input[name=day]").type(day);
  cy.contains("button", "Book").click();
}

export const row = (desk) => cy.contains("[data-cy=booking]", desk);
```

`addBooking` prepares data by request, and `fillBooking` uses the form. The two names make clear which one a test uses.

### Step 4: the journeys

```javascript
// cypress/e2e/booking.cy.js
import { addBooking, fillBooking, row } from "../support/desks";

describe("booking a desk", () => {
  beforeEach(() => {
    cy.signIn("mina");
  });

  it("books a desk and keeps it after a reload", () => {
    cy.visit("/");
    cy.get("[data-cy=count]").should("have.text", "0 bookings");

    fillBooking("A2");

    row("A2").should("contain", "2026-06-01").and("contain", "mina");
    cy.reload();
    row("A2").should("be.visible");
  });

  it("refuses a desk that is taken", () => {
    addBooking("A1");
    cy.visit("/");
    cy.get("[data-cy=count]").should("have.text", "1 bookings");

    fillBooking("A1");

    cy.get("[role=alert]").should("have.text", "This desk is taken");
    cy.get("[data-cy=booking]").should("have.length", 1);
  });

  it("cancels only the chosen booking", () => {
    addBooking("A1");
    addBooking("A2");
    cy.visit("/");

    row("A1").contains("button", "Cancel").click();

    cy.get("[data-cy=count]").should("have.text", "1 bookings");
    row("A2").should("be.visible");
  });
});
```

Look at the details:

- After `cy.visit`, the first test waits for "0 bookings". So it knows that the page is ready before it types.
- The reload proves that the server has stored the booking. Without it, a page that only adds a row on the screen would pass.
- The last test has two bookings. With only one, a button that deletes everything would not be noticed.

### Step 5: sign-in and failure

```javascript
// cypress/e2e/sign-in.cy.js
it("signs in through the form", () => {
  cy.visit("/");
  cy.get("input[name=name]").type("omar");
  cy.get("input[name=password]").type("secret{enter}");
  cy.get("[data-cy=user]").should("have.text", "omar");
});

it("tells the user when bookings cannot be loaded", () => {
  cy.signIn("mina");
  cy.intercept("GET", "/api/bookings", {
    statusCode: 503,
    body: { error: "Please try again later" },
  });
  cy.visit("/");
  cy.get("[role=alert]").should("have.text", "Please try again later");
});
```

The first test uses the Enter key, since many people do. The second uses an own answer, because you cannot ask the real server to fail.

### Step 6: accessibility in passing

Some checks cost little. With the package `cypress-axe`, one command searches the page for common problems, such as missing labels or weak contrast:

```javascript
cy.visit("/");
cy.injectAxe();
cy.checkA11y();
```

It finds only a part of all problems, but that part for free. Finding elements by role and label, as you have learned, is a second quiet check.

### Step 7: does the suite notice mistakes?

Break the app on purpose and see which test turns red:

```javascript
const mistakes = {
  "server forgets to store": ["books a desk"],
  "no check for taken desks": ["refuses a desk"],
  "cancel deletes all": ["cancels only"],
  "error text is not shown": ["refuses a desk", "tells the user"],
  "wrong name after sign-in": ["signs in"],
};
const unused = new Set([
  "books a desk", "refuses a desk", "cancels only", "tells the user", "signs in",
]);
for (const [mistake, tests] of Object.entries(mistakes)) {
  tests.forEach((test) => unused.delete(test));
  console.log(`${mistake}: ${tests.length} test(s) red`);
}
console.log("tests that never help:", unused.size);
```

Output:
```text
server forgets to store: 1 test(s) red
no check for taken desks: 1 test(s) red
cancel deletes all: 1 test(s) red
error text is not shown: 2 test(s) red
wrong name after sign-in: 1 test(s) red
tests that never help: 0
```

Such a small table is a good way to judge a suite. A mistake without a red test shows a gap. A test that is never red alone may be unnecessary.

### What was left out, and why

There is no test for a booking without a day, although the server refuses it. This rule belongs to a fast test of the server, and one look at the message on the page would add little. There is no test for each of the three desks, because they all take the same way. And there is no test that signs out, since the app has no such button. Say such things in the description of the suite. Then a gap is a decision and not an accident.

The whole suite has five or six tests and runs in some seconds. Each new test must answer the question: which mistake would only this one find?

### Exercise

The server allows only the owner to cancel a booking. The page shows the button for all bookings. Write a test in which Omar tries to cancel Mina's booking. What do you expect, and what do you notice about the app?

### Solution

```javascript
it("does not cancel the booking of another person", () => {
  cy.signIn("mina");
  addBooking("A1");
  cy.signIn("omar");
  cy.visit("/");

  cy.intercept("DELETE", "/api/bookings/*").as("cancel");
  row("A1").contains("button", "Cancel").click();
  cy.wait("@cancel");

  row("A1").should("be.visible");
});
```

The booking stays, because the server checks the owner. But the server answers 200 and the page says nothing, so Omar thinks that the button is broken. The test has shown a weakness of the app: the button should not be there, or the server should answer 403 with a message. Note `cy.wait`: without it, the check would pass before the server had answered.

### Key points

- Begin with the few journeys that must never break.
- Reset data before each test, and protect real systems from it.
- Prove storage with a reload, and "only this one" with two items.
- Use own answers for failures of the server.
- Break the app on purpose to judge the suite.

### Questions

Question: How do you decide what to cover with end to end tests?
Answer: I ask which journeys would hurt the business if they broke, such as signing in, buying or booking. These few get tests through the whole app. Variations and special cases go to unit and component tests, which are faster and more exact.

Question: Why does your booking test reload the page?
Answer: The page could show the new booking only in its own memory. After a reload, everything comes from the server. If the booking is still there, it was really stored.

Question: Why does the cancel test create two bookings?
Answer: With one booking, "deletes the right one" and "deletes all" look the same. The second one proves that only the chosen booking disappears.

## Interview preparation: Cypress
Interviews on Cypress go in three directions: how the tool works, how you keep tests stable, and how you would build a suite.

### Short answers you should have ready

| Topic | The core of the answer |
|---|---|
| architecture | test code runs in the browser beside the app, Node.js in the background |
| command queue | commands are noted first and run after the test function |
| repetition | queries and checks repeat, actions run once |
| default time limit | four seconds for finding and checking |
| `then` and `should` | once, and repeated |
| `cy.intercept` | watch or answer requests of the page |
| `cy.request` | send a request from Node.js, no CORS, shares cookies |
| `cy.task` | run code in Node.js, for example for the database |
| `cy.session` | store and restore a sign-in under an id |
| test isolation | browser is cleared before each test |
| limits | one tab, `cy.origin` for other origins, JavaScript only |

### What does this print?

```javascript
it("puzzle", () => {
  let text = "start";
  console.log("A", text);
  cy.wrap("page").then((value) => {
    text = value;
    console.log("B", text);
  });
  console.log("C", text);
  cy.then(() => console.log("D", text));
});
```

The order is `A start`, `C start`, `B page`, `D page`. A and C run while the queue is being filled, B and D when it is worked off. If you can explain this, you have understood the most difficult part of Cypress.

### Find the mistakes

```javascript
it("test 1", async () => {
  cy.visit("https://test.example.com/orders");
  cy.wait(5000);
  const row = await cy.get(".table > div:nth-child(2)");
  if (row.text().includes("open")) {
    cy.get(".btn").click({ force: true });
  }
  cy.get(".error").should("not.exist");
});
```

1. The name says nothing.
2. The full address stands in the test and not in `baseUrl`.
3. A fixed pause of five seconds.
4. `async` and `await` do not fit Cypress commands.
5. The selector depends on position and classes.
6. The `if` makes the test do nothing if the text is another one, and it stays green.
7. `force: true` hides a covered or disabled button.
8. The last check is true from the start, so it proves nothing.

Then say what you would write: prepare an open order by request, visit, find the row by its text, click the button, wait for the request, and check the new state.

### Pictures and visual tests

You may be asked how to notice that a page looks wrong. Functional checks do not see that a text runs over a picture. **Visual tests** compare a picture with an approved one. Cypress makes pictures with `cy.screenshot()`, and a plugin or a service compares them. They need fixed fonts, data, sizes and no animation, or they report differences all the time. Use them for a few important pages or for a component library.

### Tasks at the keyboard

Often you get a small page and 30 minutes. Do not begin to type at once. Say which journey you test first and why. Make one test work from beginning to end, with a stable selector and one good check. Then add a failure case with `cy.intercept`. Name things that you leave out for lack of time, such as data for parallel runs. If something does not work, read the message aloud and use the command log. The interviewer learns more from how you search than from a finished result.

### Exercise

Scenario: your team has 400 Cypress tests. The run takes 70 minutes, and each day about ten different tests are red. The developers repeat the run until it is green. You are asked to repair this. How do you go on?

### Solution

First I collect facts: which tests failed in the last four weeks, how often, with which message. Usually a few causes explain most of it: shared users, fixed pauses, a slow test system. I take the worst thirty out of the deciding run at once, so that red means something again, and note who repairs them. Then I repair by cause and not by test: own data for each test, sign-in by session, waiting for requests. In parallel I cut the time: find doubles, move tests of single forms to component tests, spread the files over four machines with their own database. The goal is a deciding run of about ten minutes with 60 to 80 good tests, and a full run at night. At last, a rule: a test that needs a retry appears in a list that is discussed each week.

### Exercise

Scenario: a page has a payment form of a provider in a frame from another origin. The manager wants "everything tested with Cypress". What do you propose?

### Solution

The browser does not let code of our page look into a foreign frame, and the provider can change its form at any time. I test up to the border: the order is created with the right amount, and the frame is loaded with the right address. For the way back I send the message of the provider, a webhook with a correct signature, by `cy.request` or a task, and check that the page shows "paid". If the provider has a test mode with a page that is meant for automatic tests, one test at night can go through it. I would say openly that the form itself is the responsibility of the provider, and that we notice problems there through monitoring of real payments.

### Exercise

Scenario: a test passes locally in Chrome and fails in the build in Electron with "element is covered by another element". What do you check?

### Solution

The size of the window first. The build uses the size of the settings, and locally I may see another one, so the page has another layout there, and a fixed bar covers the button. The picture of the failure shows this. Then the browser: the build should run the same one as the users, so I set `--browser chrome`. If the button is really covered at that size, it is a mistake of the page that some users have too. I would report it and not use `force`.

### Key points

- Explain the queue and the repetition with a small example.
- Name the limits of the tool openly, with a way around each.
- For unstable suites, collect facts, repair causes and shrink the deciding run.
- Never propose `force` or a longer pause as the first repair.

### Questions

Question: What are the most important strengths and weaknesses of Cypress?
Answer: Strong are the automatic waiting, the clear view of each step, the control of network and time, and the quick start. Weak are the limit to one tab, the special rules for other origins, experimental support for WebKit, and that parallel runs need several machines with a service or own work.

Question: How do you make sure that Cypress tests stay stable?
Answer: Each test creates its own data and signs in by session. I wait for states and requests and never for a time, use stable selectors, and start a new chain after actions. Failed attempts are recorded, and unstable tests are repaired or removed from the deciding run.

Question: How many end to end tests should a project have?
Answer: As few as are needed to prove the main journeys, often some dozens. They are slow and depend on everything. Rules and variations are tested at lower levels, where a failure also shows the place.

Question: How do you test an app with two user roles?
Answer: With one session for each role and the role in the id. For each protected action I have one test for the allowed role, and one that shows that the other role neither sees the button nor succeeds with a direct request to the API.
