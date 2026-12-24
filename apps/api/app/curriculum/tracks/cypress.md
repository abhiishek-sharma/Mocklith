---
title: Cypress
group: tools
summary: Write browser tests that wait by themselves, and know where the tool has limits.
aliases: Cypress.io, Cypress testing
---

# Basic

## A first test in the browser
Cypress is a test tool for web apps. A test visits a page, acts on it and checks the result, while you watch each step in a real browser. After a run you can click a step in the command log and see how the page looked at that moment. `cy.get` finds elements, `cy.contains` finds them by text, and `.should` checks something. You group tests with `describe` and `it`. Put your app's address in the `baseUrl` setting, so tests use short paths. Before each end to end test, Cypress by default clears the page, cookies and storage. So a test must not rely on the one before it. Start each one with its own visit.

```javascript
describe("cart", () => {
  it("adds a pen", () => {
    cy.visit("/pens");
    cy.contains("button", "Add to cart").click();
    cy.get("[data-cy=cart-count]").should("have.text", "1");
  });
});
```

Question: Why must each Cypress test visit its page and set up its own state?
Answer: By default Cypress clears the page, cookies and storage before each test. A test that relies on the previous one fails, and independent tests can also be run alone or in any order.

## Queries that try again
Pages load data late, so Cypress repeats queries for you. When `cy.get` is followed by `.should`, Cypress looks for the element and checks it again until the check passes or the time limit, four seconds by default, is over. You do not need fixed waits such as `cy.wait(3000)`. Only queries and checks are repeated. An action such as `.click()` waits until the element can be clicked and then runs once, because clicking twice could do harm. So if a click has no effect because the page was not ready, Cypress does not click again. Choose elements by a test attribute such as `data-cy`, since classes and structure change with the design.

```javascript
cy.get("[data-cy=search]").type("pen{enter}");
cy.get("[data-cy=result]").should("have.length", 3);
cy.get("[data-cy=result]").first().should("contain", "Blue pen");
```

Question: Why does Cypress repeat a check but not a click?
Answer: Looking at the page again changes nothing, so it is safe to repeat. A click can submit a form or buy something, so repeating it could cause the action twice.

# Intermediate

## Commands are queued, not run at once
A Cypress command does not run on the line where you write it. It is added to a queue, and the queue runs after your test function has returned. That is why `const text = cy.get("h1").text()` cannot work: the element has not been looked up yet. To use a value, pass a function to `.then()`, which runs when its turn comes. Commands look like promises, but they are not, so `async` and `await` do not work with them. For the same reason, a normal `if` cannot depend on what a command will find later. Conditional tests are usually a sign that the test does not control its data. Set up a known state, and then you know what must be on the page.

```javascript
cy.get("[data-cy=total]").then(($el) => {
  const total = Number($el.text());
  expect(total).to.be.greaterThan(0);
});

cy.get("[data-cy=user]").invoke("text").as("userName");
cy.get("@userName").should("not.be.empty");
```

Question: Why can you not store the result of cy.get in a normal variable and use it on the next line?
Answer: The command is only placed in a queue at that moment and runs after the test function has returned. The value exists later, so you must use it inside a then callback or through an alias.

## Watching and faking network calls
`cy.intercept` watches requests that match a method and an address. Without an answer of your own, the request goes to the real server, and you can wait for it by its alias. That is much better than a fixed pause, because the test goes on when the response arrives. If you add an answer, Cypress returns it and the server is never asked. This makes empty lists and server errors easy to test. Set up the intercept before the visit or click that sends the request. Fake answers make tests fast and stable, but they can drift away from the real API. So keep a few important journeys on the real server.

```javascript
cy.intercept("GET", "/api/orders", { statusCode: 500 }).as("orders");
cy.visit("/orders");
cy.wait("@orders");
cy.get("[role=alert]").should("contain", "Try again");
```

Question: Why is waiting for an alias better than waiting three seconds?
Answer: The alias ends the wait exactly when the response has arrived, so the test is neither slow nor too early. A fixed time is a guess that is too long on some runs and too short on others.

# Advanced

## What running inside the browser means
Most browser tools send commands from outside. Cypress runs your test code inside the browser, next to the app, with a Node process behind it for files, network control and tasks. This gives direct access to the page's `window`, control of the clock with `cy.clock`, and quick, clear feedback. It also sets limits. A test drives one browser tab, so for a link that opens a new tab you check the link's address, or remove the `target` attribute and follow it in the same tab. Browser rules about origins apply too, so commands for a page on another origin must be placed inside `cy.origin`.

Your test code cannot call a database or read files directly, because it runs in the browser. Use `cy.task` to run such code in Node. If your app needs several tabs or two users at the same time in separate browsers, a tool that controls the browser from outside is a better fit.

```javascript
cy.visit("/login");
cy.contains("button", "Sign in with company account").click();
cy.origin("https://login.example.org", () => {
  cy.get("#user").type("tester");
  cy.contains("button", "Continue").click();
});
cy.location("pathname").should("eq", "/home");
```

Question: Why can a Cypress test not query the database directly, and what do you do instead?
Answer: The test code runs in the browser, which has no access to the database or the file system. Define a task that runs in the Node process and call it with cy.task.

## Fast sign in and suites that stay quick
Signing in through the form before each test costs time and repeats the same check. `cy.session` runs your sign in steps once, saves cookies and storage under an id, and restores them later. Put everything that changes the session, such as the user name, into the id. Otherwise one user's session is given to another. A `validate` function checks that the saved session still works and signs in again if not. After it, call `cy.visit`, because the page is blank.

For the first setup, a request with `cy.request` is much faster than filling in the form. The same is true for data: create it through the API, and use the interface only for what the test is about. A few long journeys are fine, but a separate test for each small check spends most of its time on loading pages. To shorten the whole run, split the spec files over several machines, and keep files similar in length, because one file is not split.

```javascript
Cypress.Commands.add("signIn", (email, password) => {
  cy.session(
    ["user", email],
    () => {
      cy.request("POST", "/api/login", { email, password });
    },
    {
      validate() {
        cy.request("/api/me").its("status").should("eq", 200);
      },
    },
  );
});
```

Question: What can go wrong if the id of a saved session does not include the user name?
Answer: Two different users would share one saved session. A test that should run as a member could get the administrator's cookies, so it passes or fails for the wrong reason.
