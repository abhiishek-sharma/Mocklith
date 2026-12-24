---
title: Going further
level: intermediate
---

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

### Key points

- The command is only placed in a queue at that moment and runs after the test function has returned.

### Questions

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

### Key points

- The alias ends the wait exactly when the response has arrived, so the test is neither slow nor too early.

### Questions

Question: Why is waiting for an alias better than waiting three seconds?
Answer: The alias ends the wait exactly when the response has arrived, so the test is neither slow nor too early. A fixed time is a guess that is too long on some runs and too short on others.
