---
title: Going further
level: intermediate
---

## Variables and environments
A variable, written `{{baseUrl}}`, keeps a value in one place. An environment is a set of variables, such as one for your computer and one for the test system. Change the environment and the same requests go to another server. When a name exists in several places, the narrower scope wins, so a collection variable is hidden by an environment variable with the same name. This is a common reason for "I changed the value and nothing happened". A script can save a value from one response, such as a new order's id, and the next request uses it. Keep secrets in values that stay on your computer or in Postman's vault, not in shared values.

```javascript
// Script that runs after the response of POST {{baseUrl}}/orders
const order = pm.response.json();
pm.environment.set("orderId", order.id);
```

### Key points

- Check whether the selected environment also defines baseUrl.

### Questions

Question: You changed baseUrl in the collection, but requests still go to the old server. What do you check?
Answer: Check whether the selected environment also defines baseUrl. The environment has a narrower scope than the collection, so its value wins.

## Writing tests for responses
In Postman, scripts written in JavaScript can run after each response and check it. `pm.test` gives a check a name, and inside it you compare the status, the headers or the body. Check what clients rely on: the status, the important fields and their types, and that a request without a token is refused. Do not compare the whole body with a saved copy. Times and ids change, and the test then fails for no real reason. Test error cases as well, since most collections cover only the good path. Keep each request able to run without the ones before it where you can. Long chains break at the first failure and hide the rest.

```javascript
pm.test("returns the created order", () => {
  pm.response.to.have.status(201);
  const order = pm.response.json();
  pm.expect(order.id).to.be.a("number");
  pm.expect(order.quantity).to.eql(2);
});

pm.test("answers in under one second", () => {
  pm.expect(pm.response.responseTime).to.be.below(1000);
});
```

### Key points

- Values such as ids and times change with each call, so the test fails although the API is fine.

### Questions

Question: Why is it a weak test to compare the whole response body with a saved copy?
Answer: Values such as ids and times change with each call, so the test fails although the API is fine. Check the status, and the fields and types that clients rely on, instead.
