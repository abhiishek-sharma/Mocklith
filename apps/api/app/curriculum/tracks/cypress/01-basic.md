---
title: The basics
level: basic
---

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

### Key points

- By default Cypress clears the page, cookies and storage before each test.

### Questions

Question: Why must each Cypress test visit its page and set up its own state?
Answer: By default Cypress clears the page, cookies and storage before each test. A test that relies on the previous one fails, and independent tests can also be run alone or in any order.

## Queries that try again
Pages load data late, so Cypress repeats queries for you. When `cy.get` is followed by `.should`, Cypress looks for the element and checks it again until the check passes or the time limit, four seconds by default, is over. You do not need fixed waits such as `cy.wait(3000)`. Only queries and checks are repeated. An action such as `.click()` waits until the element can be clicked and then runs once, because clicking twice could do harm. So if a click has no effect because the page was not ready, Cypress does not click again. Choose elements by a test attribute such as `data-cy`, since classes and structure change with the design.

```javascript
cy.get("[data-cy=search]").type("pen{enter}");
cy.get("[data-cy=result]").should("have.length", 3);
cy.get("[data-cy=result]").first().should("contain", "Blue pen");
```

### Key points

- Looking at the page again changes nothing, so it is safe to repeat.

### Questions

Question: Why does Cypress repeat a check but not a click?
Answer: Looking at the page again changes nothing, so it is safe to repeat. A click can submit a form or buy something, so repeating it could cause the action twice.
