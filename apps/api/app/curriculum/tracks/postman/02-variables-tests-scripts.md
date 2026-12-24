---
title: Variables, checks and scripts
level: intermediate
---

## Variables and environments
Your requests go to `http://localhost:3000`. Tomorrow you want to send the same ones to the test system. You do not want to change 40 addresses. You need a name for the changing part.

### A variable

In Postman, `{{baseUrl}}` is replaced by the value of the variable `baseUrl` just before sending. It works in the address, in headers, in the body and in the sign-in fields. If the name is unknown, Postman shows it in red and sends the text with the braces, which gives an error such as "could not resolve host".

### Environments

An **environment** is a named set of variables. You make one for each system:

| Variable | Local | Test |
|---|---|---|
| `baseUrl` | `http://localhost:3000` | `https://test.example.com` |
| `token` | `demo-token` | from the sign-in |
| `customerId` | `1` | `50012` |

Choose the environment in the corner of the window, and all requests go to the other system. The names must be the same in each one.

> Look at the chosen environment before you send something that deletes or changes data. Many people have cleared the wrong system. Give the environment for production a clear name and only a token that can read.

### Five scopes

Variables can live in different places. From wide to narrow:

1. **global**: everywhere in the workspace
2. **collection**: for all requests of one collection
3. **environment**: for the chosen environment
4. **data**: from a file during a run of the collection
5. **local**: set by a script, only for this request or run

If a name exists several times, the **narrowest** wins:

```javascript
const scopes = {
  global: { baseUrl: "http://old.example.com" },
  collection: { baseUrl: "http://localhost:3000", limit: "20" },
  environment: { baseUrl: "https://test.example.com" },
  data: {},
  local: { limit: "5" },
};

function get(name) {
  for (const scope of ["local", "data", "environment", "collection", "global"]) {
    if (name in scopes[scope]) return scopes[scope][name];
  }
  return undefined;
}

const fill = (text) =>
  text.replace(/{{(\w+)}}/g, (whole, name) => get(name) ?? whole);

console.log(fill("{{baseUrl}}/orders?limit={{limit}}&page={{page}}"));
```

Output:
```text
https://test.example.com/orders?limit=5&page={{page}}
```

This order explains the sentence "I changed the value, and nothing happens". You changed the collection variable, but the environment has one with the same name. Hold the mouse over the variable in the address, and Postman shows the value and where it comes from.

A sensible split: values that differ between systems go into environments, and values that are the same everywhere go into the collection. Avoid globals, since nobody remembers them.

### Reading and writing in scripts

```javascript
pm.environment.set("orderId", 42);
pm.collectionVariables.set("lastRun", "ok");
pm.variables.set("onlyNow", "x");        // local
pm.variables.get("baseUrl");             // looks through all scopes
pm.environment.unset("orderId");
```

Read with `pm.variables.get`, because it follows the same order as the braces. A number is stored, but in an address it becomes text. Objects should be stored as text with `JSON.stringify`, since otherwise you may get `[object Object]`.

### Values that Postman invents

Names with a dollar sign create values: `{{$guid}}` a unique id, `{{$timestamp}}` the time in seconds, `{{$randomInt}}` a number up to 1000. There are many more for names, cities and texts. They are practical for data that must be unique, for example an e-mail address `user-{{$guid}}@example.com`. Every use gives a new value. If you need the same one twice, store it in a variable first.

### Secrets

A variable can have a value that is shared with the team and a local value that stays with you. The words for the two have changed between versions. The rule stays: **tokens and passwords belong only in the local value**, or in the vault, a protected store on your device. The type "secret" only hides the value on the screen with dots. It does not protect it from being exported.

### Exercise

The collection has `baseUrl = http://localhost:3000`. The environment "Test" has `baseurl = https://test.example.com`. You choose "Test", and the requests still go to localhost. Why?

### Solution

Names of variables distinguish upper and lower case. `baseurl` and `baseUrl` are two variables. Postman finds no `baseUrl` in the environment and goes on to the collection. Rename it in the environment. If the collection had no value, you would see the error at once. So some teams leave the collection value empty on purpose.

### Key points

- `{{name}}` is replaced before sending, in every part of the request.
- An environment holds the values for one system.
- The narrowest scope wins: local, data, environment, collection, global.
- Secrets stay in local values or the vault, never in shared values.

### Questions

Question: You change baseUrl in the collection, but requests still go to the old server. What do you check?
Answer: Whether the chosen environment, a script or a data file defines the same name. All of these are narrower than the collection, so they win. Pointing at the variable shows its present value and source.

Question: What is the difference between a collection variable and an environment variable?
Answer: A collection variable belongs to the collection and is the same for all systems. An environment variable depends on the chosen environment, so it suits addresses, ids and tokens that differ between local, test and production.

Question: Does the type secret protect a variable?
Answer: Only from people who look at the screen. The value can still be read by scripts and may be part of a shared or exported environment. Real secrets stay local or come from the vault or the build system.

## Tokens, keys and OAuth in requests
Nearly every API wants to know who is asking. The tab Authorization knows the usual kinds. If you understand what each of them sends, you can also repair them.

### What is really sent

| Type | On the wire |
|---|---|
| API key | a header or query value with a name of your choice |
| Bearer token | `Authorization: Bearer <token>` |
| Basic auth | `Authorization: Basic <base64 of user:password>` |
| OAuth 2.0 | gets a token first, then sends it as bearer |
| signatures (AWS and others) | a header calculated from the request and a secret |

Basic is not encrypted. Base64 is only another way to write the same bytes:

```javascript
const header = "Basic " + Buffer.from("mina:secret:1").toString("base64");
console.log(header);

const text = Buffer.from(header.slice(6), "base64").toString();
const colon = text.indexOf(":");
console.log(text.slice(0, colon), "|", text.slice(colon + 1));
```

Output:
```text
Basic bWluYTpzZWNyZXQ6MQ==
mina | secret:1
```

So Basic is acceptable only over HTTPS. A password may contain a colon, and a user name may not, since the first colon separates them.

An API key in the address is a poor idea. Addresses appear in logs, in histories and in the `Referer` header. Use a header if the API allows it.

### Getting a token by OAuth 2.0

With **OAuth 2.0**, an authorization server issues tokens that are valid for a short time. Two flows are important when you test:

**Client credentials**: a program signs in as itself. There is no user. In curl:

```bash
curl -s https://auth.example.com/token \
  -u "$CLIENT_ID:$CLIENT_SECRET" \
  -d "grant_type=client_credentials" -d "scope=orders.read"
```

The answer is JSON with `access_token`, `token_type` and `expires_in`.

**Authorization code with PKCE**: a person signs in on a page in the browser. The server sends the browser back with a code, and the app exchanges it for a token. By hand this is tiresome. In Postman, choose OAuth 2.0, enter the addresses, the client id and the scope, and press "Get New Access Token". A window opens, you sign in, and the token is stored. The callback address that Postman shows must be registered at the authorization server, or you get an error about a redirect address that does not match.

### Looking inside a token

Many tokens are a **JWT**: three parts, separated by dots. The middle one is readable JSON:

```javascript
const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
const token = [
  encode({ alg: "HS256" }),
  encode({ sub: "mina", scope: "orders.read", exp: 1767225600 }),
  "signature",
].join(".");

const claims = JSON.parse(Buffer.from(token.split(".")[1], "base64url"));
console.log(claims.sub, claims.scope);
console.log(new Date(claims.exp * 1000).toISOString());
```

Output:
```text
mina orders.read
2026-01-01T00:00:00.000Z
```

With this you answer the most common question about a 401 in seconds: has the token expired, was it made for this API (`aud`), and does it have the right scope? Decode on your own computer. A token pasted into a foreign website is a key given away.

### 401 or 403

- **401**: the server does not know who you are. The token is missing, expired or damaged. Get a new one.
- **403**: the server knows you, but you may not do this. A new token of the same kind does not help. You need another role or scope.

Our practice server answers 401 without the token. Look at the header `WWW-Authenticate` of real servers. It often names the reason, such as `error="invalid_token"`.

### Setting it up once

Choose the type at the collection with `{{token}}`, and let requests inherit it. If a request has its own `Authorization` header in the tab Headers as well, two sources fight for one name, so remove it. Check in the console what was sent.

### Testing the protection itself

For each protected operation, three requests belong into your collection:

1. without a token, expect 401
2. with a valid token of a user without the right, expect 403 or 404
3. with a valid token of user A for an object of user B, expect 403 or 404

The third is the most important. The mistake that any signed-in user can read any object by changing the id is one of the most common holes in APIs.

### Exercise

A request works in the morning and gives 401 after lunch. A colleague with the same collection has no problem. What do you look at, and how do you avoid it?

### Solution

The token has probably expired. Decode the middle part and compare `exp` with the present time. The colleague fetched a new one later. Get a new token. To avoid it, use the OAuth 2.0 support that can refresh tokens, or a script before the request that fetches one when the old one is nearly over. The next lessons show such a script.

### Key points

- Each kind of sign-in ends in a header that you can check in the console.
- Basic is only an encoding, so it needs HTTPS.
- The middle part of a JWT is readable and shows expiry and scope.
- 401 means "who are you?", and 403 means "you may not".
- Test access without a token and with the token of another user.

### Questions

Question: What is the difference between status 401 and 403?
Answer: 401 means that valid sign-in data is missing, for example an expired token, so signing in again can help. 403 means that the server knows the caller, but the caller lacks the right. Another token for the same user changes nothing.

Question: Is Basic authentication safe?
Answer: Only over HTTPS and with care. The header contains user and password in Base64, which anyone can decode. The password is sent with each request, so tokens with a short life are usually better.

Question: How do you find out why a JWT is refused?
Answer: I decode its middle part locally and look at the expiry time, the issuer, the audience and the scope. Then I check whether the header is spelled correctly and whether the token was cut or has an extra space.

Question: Which requests test the authorization of an endpoint?
Answer: One without a token, one with a user who lacks the role, and one in which a user asks for an object of another user. All must be refused. Only then I test the case that is allowed.

## Checking responses with tests
You press Send, look at the answer and nod. With 40 requests after each change, nobody does this carefully. Let Postman look. In the tab Scripts, part "Post-response", you write JavaScript that runs after each answer.

```javascript
pm.test("creates the order", () => {
  pm.response.to.have.status(201);
  const order = pm.response.json();
  pm.expect(order.id).to.be.a("number");
  pm.expect(order).to.include({ item: "pad", quantity: 3, status: "open" });
});
```

`pm.test` takes a name and a function. If the function throws an error, the test fails. `pm.expect` comes from the library Chai and throws if the expectation is not met. The results stand in the tab with the test results below the answer.

### What pm.response offers

| Expression | Gives |
|---|---|
| `pm.response.code` | the status as a number |
| `pm.response.json()` | the body as an object, throws if it is no JSON |
| `pm.response.text()` | the body as text |
| `pm.response.headers.get("Location")` | one header |
| `pm.response.responseTime` | milliseconds |
| `pm.response.to.have.status(201)` | checks the status |
| `pm.response.to.have.header("ETag")` | checks that a header exists |

### Expectations you need every day

```javascript
pm.expect(value).to.eql({ a: 1 });            // same content
pm.expect(value).to.equal(5);                 // same value, like ===
pm.expect(list).to.be.an("array").that.is.not.empty;
pm.expect(list).to.have.lengthOf(3);
pm.expect(order).to.have.property("status", "open");
pm.expect(order.status).to.be.oneOf(["open", "sent"]);
pm.expect(order.id).to.match(/^\d+$/);
pm.expect(error.message).to.include("quantity");
```

For objects and lists use `eql`. `equal` asks whether both are the very same object, and that is never true for data from an answer.

### Several small tests

If the first expectation in a test fails, the rest of that function does not run. So put independent questions into separate tests with good names:

```javascript
pm.test("status is 200", () => pm.response.to.have.status(200));

pm.test("every order is open", () => {
  const orders = pm.response.json();
  pm.expect(orders).to.be.an("array").that.is.not.empty;
  for (const order of orders) {
    pm.expect(order.status, `order ${order.id}`).to.equal("open");
  }
});
```

The second parameter of `pm.expect` appears in the message, so you see which order was wrong. `not.empty` is important: a loop over an empty list checks nothing and would be green.

### Checking the shape

For large answers, describe the shape with **JSON Schema** and check it in one line:

```javascript
const schema = {
  type: "object",
  required: ["id", "item", "quantity", "status"],
  properties: {
    id: { type: "integer" },
    item: { type: "string", minLength: 1 },
    quantity: { type: "integer", minimum: 1 },
    status: { enum: ["open", "sent", "cancelled"] },
  },
};

pm.test("order has the right shape", () => {
  pm.response.to.have.jsonSchema(schema);
});
```

Keep the schema in one place, for example as text in a collection variable, if several requests return orders.

### What to check, and what not

Check what clients rely on: status, content type, important fields and their types, rules such as "all are open", and the header `Location` after creating something. Check errors too: the status and a stable code.

Do not compare the whole body with a stored copy. Ids and times change with each call, and a new field that disturbs nobody would make the test red. Be careful with times: `responseTime` below 200 fails on a slow network although the API is fine. Use a generous limit as an alarm, and measure speed with other tools.

### A test that cannot fail

This one is always green:

```javascript
const results = [];
function test(name, check) {
  try {
    check();
    results.push(`pass ${name}`);
  } catch (error) {
    results.push(`fail ${name}: ${error.message}`);
  }
}

const order = { status: "cancelled" };
test("compares only", () => order.status === "open");
test("really checks", () => {
  if (order.status !== "open") throw new Error(`status is ${order.status}`);
});
console.log(results.join("\n"));
```

Output:
```text
pass compares only
fail really checks: status is cancelled
```

A comparison alone throws nothing, so nobody hears about the result. In Postman the same happens with `() => pm.response.code === 200` without `pm.expect`. So see each new test fail once: change the expected value for a moment.

### Tests for all requests

Scripts at a folder or at the collection run for **each** request in it. That is the right place for general rules: the answer is JSON, no answer has a 5xx status, and a header with the request id exists.

### Tests help in the open app too

These checks are not only for automatic runs. While you explore, a red line tells you at once that the environment is wrong or the token has expired, long before you read the body.

### Exercise

Write tests for "Create with text", in which the quantity is `"5"`. Expect 422 and an error text that names the quantity. The list of orders must not be longer afterwards. Where do you check the last point?

### Solution

```javascript
pm.test("refuses a quantity as text", () => {
  pm.response.to.have.status(422);
  pm.expect(pm.response.json().error).to.include("quantity");
});
```

The last point cannot be seen in this answer. You need a second request, "List orders", which compares the number with one stored before. In a run of the collection, both stand one after the other. Check a side effect only where it matters, since each additional step can fail for other reasons.

### Key points

- `pm.test` fails if its function throws, and `pm.expect` throws when something is wrong.
- Use `eql` for the content of objects and lists.
- Protect loops against empty lists.
- Check what clients rely on, not the whole body.
- Let every new test fail once on purpose.

### Questions

Question: Why is it a weak test to compare the whole body with a stored copy?
Answer: Ids, times and new fields change although the API works, so the test fails without a reason, and soon everybody ignores it. I check the status, the important fields, their types and the rules that clients need.

Question: A Postman test is green although the status is 500. How can that be?
Answer: Perhaps it only contains a comparison without an expectation, so nothing is thrown. Or it loops over an empty list, or the check stands in a callback that never ran. I change the expected value to see whether the test can fail at all.

Question: What is the difference between equal and eql in the expectations?
Answer: `equal` is strict equality, so two objects with the same content are not equal. `eql` compares the content deeply. For numbers and texts both work, for data from a response I use `eql`.

Question: Where do you put a check that is valid for all requests?
Answer: In the script of the collection or folder, since it runs after each request inside. There I check general rules such as the content type or that no answer is a server error.

## Scripts that prepare and connect requests
To delete an order, you need its id. To create one, you need a token. Copying these values by hand from one answer to the next request is dull. Scripts do it for you.

### When which script runs

There are scripts before the request ("Pre-request") and after the response. Both exist at the collection, at the folder and at the request. The order is always the same:

```javascript
const levels = ["collection", "folder", "request"];
const steps = [
  ...levels.map((level) => `${level}: before`),
  "-- request is sent --",
  ...levels.map((level) => `${level}: after`),
];
console.log(steps.join("\n"));
```

Output:
```text
collection: before
folder: before
request: before
-- request is sent --
collection: after
folder: after
request: after
```

### Handing a value on

After "Create an order":

```javascript
const order = pm.response.json();
pm.collectionVariables.set("orderId", order.id);
```

The next request uses the address `{{baseUrl}}/orders/{{orderId}}`. This is called **chaining**. If creating failed, `order.id` is undefined, and the following requests fail for a confusing reason. So check first:

```javascript
pm.test("order was created", () => pm.response.to.have.status(201));
if (pm.response.code === 201) {
  pm.collectionVariables.set("orderId", pm.response.json().id);
} else {
  pm.collectionVariables.unset("orderId");
}
```

### Fetching a token when it is needed

A pre-request script at the collection can care for the token:

```javascript
const expires = Number(pm.environment.get("tokenExpires") ?? 0);

if (Date.now() > expires - 30_000) {
  const field = (key, value) => ({ key, value });
  const response = await pm.sendRequest({
    url: pm.variables.get("authUrl"),
    method: "POST",
    header: { "Content-Type": "application/x-www-form-urlencoded" },
    body: {
      mode: "urlencoded",
      urlencoded: [
        field("grant_type", "client_credentials"),
        field("client_id", pm.variables.get("clientId")),
        field("client_secret", pm.variables.get("clientSecret")),
      ],
    },
  });
  const { access_token, expires_in } = response.json();
  pm.environment.set("token", access_token);
  pm.environment.set("tokenExpires", Date.now() + expires_in * 1000);
}
```

`pm.sendRequest` sends a request from a script. In current versions it returns a promise, so you can use `await`. In older ones you pass a function that receives the error and the response. The 30 seconds are a reserve, so that the token does not expire on the way. All requests with `{{token}}` now work without any thought.

### Signing a request

Some APIs, and many webhooks, want a **signature**: a hash of the body with a secret. The receiver calculates the same and compares. In a pre-request script:

```javascript
const CryptoJS = require("crypto-js");

const time = Math.floor(Date.now() / 1000).toString();
const body = pm.variables.replaceIn(pm.request.body.raw);
const secret = pm.variables.get("webhookSecret");
const signature = CryptoJS.HmacSHA256(`${time}.${body}`, secret).toString();

pm.request.headers.upsert({ key: "X-Time", value: time });
pm.request.headers.upsert({ key: "X-Signature", value: signature });
```

`replaceIn` is the point where people lose hours. In the script, the body still contains `{{names}}`. If you sign this text, the signature does not fit the text that is sent. The effect in plain Node.js:

```javascript
import { createHmac } from "node:crypto";

const sign = (text) =>
  createHmac("sha256", "test-secret").update(text).digest("hex").slice(0, 12);

const template = '{"orderId": {{orderId}}}';
const real = template.replace("{{orderId}}", "42");
console.log(sign(template) === sign(real));
console.log(sign('{"a":1}') === sign('{"a": 1}'));
```

Output:
```text
false
false
```

The second line shows a similar trap. A single space changes the signature, so sign exactly the bytes that are sent. The receiver must also calculate it from the raw body and not from the parsed and rewritten one.

### Shared code

If several scripts need the same function, store it once. Postman has a library for packages that scripts load with `pm.require`. In a small collection, a function in the script at the collection level can also be stored as text in a variable, but this is hard to read. If scripts grow beyond some twenty lines, ask whether normal test code would be the better place.

### How a script can disturb you

- Scripts change variables that others see. A leftover `orderId` from yesterday hides that creating fails today.
- Scripts run in a protected area. They have no access to files.
- `console.log` writes to the console, including tokens. Remove such lines before sharing.
- A long chain breaks at the first error, and everything after it is red. Keep chains short.

### Finding mistakes in scripts

A script that throws an error stops, and the request may still be sent. Open the console and look for red lines. Print a value with `console.log(typeof value, value)`, because many mistakes come from a number that is really a text. If a variable is empty, check in which scope it was written and whether another script removed it. Test one request at a time before you run the folder.

### Exercise

"Create an order" must always use a new item name, and "Get one order" must check that exactly this name comes back. Write the scripts.

### Solution

Before "Create an order", with the body `{"item": "{{itemName}}", "quantity": 1}`:

```javascript
pm.collectionVariables.set("itemName", `item-${Date.now()}`);
```

After "Get one order":

```javascript
pm.test("returns the created item", () => {
  const expected = pm.collectionVariables.get("itemName");
  pm.expect(pm.response.json().item).to.equal(expected);
});
```

If you wrote `item-{{$timestamp}}` directly into the body, the value would be new too, but nobody would know it afterwards.

### Key points

- Scripts run from outside to inside: collection, folder, request, both before and after.
- Store a value only after checking that the response is right.
- A script at the collection can fetch a token when the old one is nearly over.
- Sign the text after variables were replaced, byte by byte as it is sent.

### Questions

Question: In what order do scripts run in Postman?
Answer: First the pre-request scripts of the collection, the folder and the request. Then the request is sent. After the response, the scripts run again from the collection to the request.

Question: How do you use the id of a new object in the next request?
Answer: In the script after the first request, I read the id from the JSON body and store it in a variable. The next request uses the variable in its address. I store it only if creating succeeded, and clear the old value otherwise.

Question: The signature that you calculate in a pre-request script is always refused. What may be wrong?
Answer: The script probably signs the body with the variable names still inside, or with other spaces than the sent text. I replace the variables first and sign exactly the raw text. I also check the secret, the time value and the order of the parts.

Question: What is the disadvantage of long chains of requests?
Answer: One failure makes all following requests fail, so the true cause is hidden and nothing can be run alone. I let each group create its own data and keep the chain as short as possible.

## Running collections, data files and mock servers
One click for one request is good for exploring. To check a whole API, you want one click for all.

### The collection runner

Choose "Run" at a collection or a folder. The **runner** sends the requests from top to bottom, runs the scripts, and shows a list of all tests. You set the order, the number of **iterations** (repeats), a pause between requests, and whether to stop at the first error.

Variables that a script sets stay for the following requests. So a typical folder reads like a story: create, read, change, delete, read again and expect 404.

### Cases from a file

"Refuses a wrong quantity" should be tested with 0, -1, 1.5, a text and nothing. You do not need five requests. Put the cases into a file and use it for the run:

```text
quantity,status
0,422
-1,422
1.5,422
"""two""",422
3,201
```

The request has the body `{"item": "pen", "quantity": {{quantity}}}`, and the test compares with the expected status:

```javascript
const expected = Number(pm.iterationData.get("status"));
pm.test(`quantity ${pm.iterationData.get("quantity")} gives ${expected}`, () => {
  pm.response.to.have.status(expected);
});
```

Each row is one iteration. Values from CSV are texts, or are converted by a guess, so use `Number` before you compare. A JSON file with a list of objects keeps the types and is clearer for such cases. The idea in a program:

```javascript
function statusFor(quantity) {
  return Number.isInteger(quantity) && quantity >= 1 ? 201 : 422;
}

const cases = [
  { quantity: 0, status: 422 },
  { quantity: 1.5, status: 422 },
  { quantity: "2", status: 422 },
  { quantity: 3, status: 201 },
];
for (const { quantity, status } of cases) {
  const result = statusFor(quantity) === status ? "pass" : "FAIL";
  console.log(result, JSON.stringify(quantity), status);
}
```

Output:
```text
pass 0 422
pass 1.5 422
pass "2" 422
pass 3 201
```

### Changing the order

A script can choose the next request or skip one:

```javascript
if (pm.response.json().status === "working") {
  pm.execution.setNextRequest("Get the report");   // ask again
} else {
  pm.execution.setNextRequest("Download the report");
}
```

`setNextRequest(null)` ends the run. It works only in a run of the collection, not when you press Send. With "ask again" you can create an endless loop, so count the attempts in a variable and give up after ten. In a pre-request script, `pm.execution.skipRequest()` leaves out one request. Use these seldom. A collection that jumps around is hard to understand.

### Clean data

A run should work twice in a row and at the same time as the run of a colleague.

- Create what you need, with unique names.
- Delete it at the end. If the run breaks in the middle, something stays, so a job on the test system should clear old data as well.
- Do not rely on "customer 50012 exists". Somebody will delete that customer.

### Mock servers

The web team needs the API, but it is not ready. A **mock server** answers with the examples of your collection. Postman gives you an address. A request with the same method and path as an example gets the saved response. If several examples fit, a header such as `x-mock-response-name` or `x-mock-response-code` chooses one, so that the web team can also see how its page looks after a 500.

Good points: teams work in parallel, and error cases are easy to show. Limits: a mock has no memory. After "create", the list does not contain the new order. And it says what somebody once saved, not what the real server does. When the API is ready, test against the real one.

### Monitors

A **monitor** runs a collection from the network at fixed times, for example every hour, and sends a message if a test fails. This finds outages of the API itself, of DNS and of certificates. A small set is enough: sign in, read one thing, perhaps create and delete one. It must use an account of its own with few rights, and it must not disturb real numbers such as sales reports. Monitoring tools for operations can do the same, so do not run both without a reason.

### Exercise

A run is green in the morning and red in the afternoon. The first request creates a customer with the e-mail address `test@example.com`, the last one deletes it. Around noon, a colleague stopped a run in the middle. Explain the failure and make the run stable.

### Solution

The stopped run left the customer behind, so creating it again is refused, probably with 409, and everything after it fails. Use an address that is new each time, such as `test-{{$guid}}@example.com`, stored in a variable. Then leftovers disturb nobody, and two runs can happen at the same time. Clear old test customers with a job.

### Key points

- The runner sends all requests of a collection in order and collects the tests.
- A data file repeats a run with other values, one row for each iteration.
- Runs must create their own unique data and clean up.
- Mock servers answer with saved examples and have no memory.
- Monitors run a small collection at fixed times.

### Questions

Question: How do you test the same request with twenty different inputs in Postman?
Answer: I use variables in the request and a CSV or JSON file with one row for each case, including the expected status. The runner repeats the request for each row, and the test compares with the expected value from the file.

Question: What is a mock server, and what can it not do?
Answer: It answers requests with examples saved in the collection, so that a client can be built before the server exists. It keeps no state and does not check business rules, so it does not replace tests against the real API.

Question: Your collection run fails when two people start it at the same time. What is the reason?
Answer: Both use the same data, for example a fixed e-mail address or the same order id. Each run must create its own objects with unique names and delete only those.
