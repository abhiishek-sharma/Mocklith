---
title: In depth
level: advanced
---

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

### Key points

- The test code runs in the browser, which has no access to the database or the file system.

### Questions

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

### Key points

- Two different users would share one saved session.

### Questions

Question: What can go wrong if the id of a saved session does not include the user name?
Answer: Two different users would share one saved session. A test that should run as a member could get the administrator's cookies, so it passes or fails for the wrong reason.
