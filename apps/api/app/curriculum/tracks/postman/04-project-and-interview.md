---
title: Project and interview preparation
level: advanced
---

## Project: a check suite for the orders API
You now build a suite for the practice server from the first lesson. At the end, one command starts the server, checks it and gives a clear answer.

### Step 1: list what can go wrong

Before you open a tool, write down the behavior. This list is the real work:

| No. | Situation | Expected |
|---|---|---|
| 1 | read the list | 200, all have the right shape |
| 2 | filter by status `sent` | 200, only orders with this status |
| 3 | read an unknown order | 404 with an error text |
| 4 | create without a token | 401, nothing created |
| 5 | create a good order | 201, `Location` leads to it |
| 6 | quantity 0, -1, 1.5, text, missing | 422 |
| 7 | body that is no JSON | 400 |
| 8 | delete, then read | 204, then 404 |
| 9 | delete twice | the second gives 404 |

### Step 2: the collection

```text
Orders API
  variables: baseUrl, token (empty in the shared version)
  auth: Bearer {{token}}
  script after each request: general rules
  Reading/        1, 2, 3
  Creating/       4 (No Auth), 5, 6 (with data file), 7
  Life of an order/  create, read, delete, read again, delete again
```

The script at the collection checks what must be true for every answer:

```javascript
pm.test("no server error", () => {
  pm.expect(pm.response.code).to.be.below(500);
});
if (pm.response.code !== 204 && pm.response.code !== 301) {
  pm.test("answer is JSON", () => {
    const type = pm.response.headers.get("Content-Type");
    pm.expect(type).to.include("application/json");
    pm.response.json();
  });
}
```

### Step 3: the life of an order

Create, with the body `{"item": "{{itemName}}", "quantity": 2}`:

```javascript
pm.test("creates the order", () => {
  pm.response.to.have.status(201);
  const order = pm.response.json();
  pm.expect(order).to.include({ quantity: 2, status: "open" });
  pm.expect(pm.response.headers.get("Location")).to.equal(`/orders/${order.id}`);
  pm.collectionVariables.set("orderId", order.id);
});
```

"Read again" after deleting:

```javascript
pm.test("deleted order is gone", () => pm.response.to.have.status(404));
```

The step looks trivial, but it finds a real kind of mistake: a server that answers 204 and deletes nothing.

### Step 4: the cases as a file

`cases.json` holds the wrong quantities. The value is the finished JSON text, so that types stay exact:

```json
[
  { "name": "zero", "body": "{\"item\": \"pen\", \"quantity\": 0}" },
  { "name": "fraction", "body": "{\"item\": \"pen\", \"quantity\": 1.5}" },
  { "name": "text", "body": "{\"item\": \"pen\", \"quantity\": \"2\"}" },
  { "name": "missing", "body": "{\"item\": \"pen\"}" }
]
```

The body of the request is only `{{body}}`, and the test has the name `refuses quantity: {{name}}`, built with `pm.iterationData.get("name")`.

A data file repeats everything in a run. So start this folder alone with `--folder` and the file, and the rest without it.

### Step 5: the same checks in the terminal

For a quick look after a release you need no Newman. A small shell script is enough:

```bash
#!/usr/bin/env bash
set -uo pipefail
BASE=${BASE:-http://localhost:3000}
failures=0

expect() {
  local name=$1 wanted=$2
  shift 2
  local got
  got=$(curl -sS -o /dev/null -w '%{http_code}' --max-time 5 "$@") || true
  if [ "$got" = "$wanted" ]; then
    echo "ok   $name"
  else
    echo "FAIL $name: wanted $wanted, got $got"
    failures=$((failures + 1))
  fi
}

expect "list of orders" 200 "$BASE/orders"
expect "unknown order" 404 "$BASE/orders/999999"
expect "create without token" 401 --json '{"item":"x","quantity":1}' "$BASE/orders"
exit $((failures > 0))
```

With the practice server running you see three lines with `ok` and the exit code 0. The function takes the name, the wanted status and then all options for curl. `|| true` keeps the script alive when curl itself fails. The status is `000` in that case, so the check fails as it should. `-e` is missing in the first line on purpose, because the script shall go on after a failure and count.

### Step 6: how the counting works

You can test such a function without a server, by giving it a fake `curl`:

```bash
curl() { echo "$FAKE"; }

failures=0
expect() {
  local got
  got=$(curl)
  if [ "$got" = "$2" ]; then echo "ok   $1"; else
    echo "FAIL $1: wanted $2, got $got"
    failures=$((failures + 1))
  fi
}

FAKE=200 expect "list" 200
FAKE=500 expect "create" 201
FAKE=000 expect "health" 200
echo "$failures failed"
```

Output:
```text
ok   list
FAIL create: wanted 201, got 500
FAIL health: wanted 200, got 000
2 failed
```

### Step 7: in the build

Start the server, wait for it, run Newman twice (all, then the cases), keep the reports, and stop the server. The job from the lesson on Newman needs only small changes. After a release, the shell script runs against the real address with `BASE=https://...`, and it only reads and tries a creation that must be refused.

### What this suite cannot tell

It does not say whether the API is fast under load, whether two people can create orders at the same moment, or whether the data survives a restart. Our server would fail the last one, since it keeps everything in memory. Write such open questions beside the list of cases, so that nobody believes that they are covered.

### Exercise

The team adds paging: `GET /orders?limit=2` returns at most two orders. Which three requests do you add, and what do you check?

### Solution

First, create three orders, then read with `limit=2` and expect exactly two. Second, `limit=0` and `limit=abc` must be refused or handled as documented, so ask what the rule is. Third, read without a limit and check that the length does not pass the documented maximum. "At most two" is also true for an empty list, so create your own data first, and check for exactly two.

### Key points

- Write the list of situations before you build requests.
- General rules stand once at the collection.
- Check effects by a second request, not only by the status.
- A small shell script is a good check after a release.

### Questions

Question: How do you start when you are asked to test an unknown API?
Answer: I read the description and list the operations, rules and errors. Then I try the good path by hand and note what surprises me. After that I write cases for wrong input, missing rights, unknown ids and repeats, and only then I automate the valuable ones.

Question: Why do you read an object again after deleting it?
Answer: The status of the deletion only says what the server claims. Reading again shows the effect. A server that answers 204 but keeps the object would otherwise pass the test.

Question: Why does the shell script not use set -e?
Answer: It should run all checks and report every failure, not stop at the first. It counts the failures and returns an exit code at the end, so that the build still notices them.

## Interview preparation: API tools and testing
These questions come up for backend and frontend developers and most of all for testers. The interviewer wants to know whether you understand HTTP behind the buttons.

### Short answers you should have ready

| Topic | The core of the answer |
|---|---|
| collection | saved requests with folders, scripts, sign-in and examples |
| environment | set of variables for one system |
| order of scopes | local, data, environment, collection, global |
| order of scripts | collection, folder, request, before and after |
| `pm.test` and `pm.expect` | names a test, and throws if something is wrong |
| Newman | runs a collection without the app, with an exit code |
| mock server | answers with saved examples, no memory |
| `--fail` | curl returns an error code from status 400 on |
| `-v` | shows the request, the response and TLS |
| `--resolve` | sends a name to an address of your choice |

### Questions with a trap

- **"Is a 200 always a success?"** No. Some APIs put errors into the body, GraphQL for example. A test must look at the content.
- **"GET requests cannot change anything."** They should not. The server can do what it wants, and a bad API deletes with `GET`. Then a link in a mail or a crawler can delete data.
- **"PUT or PATCH?"** `PUT` replaces the whole object, and `PATCH` changes parts. Test what happens to fields that you leave out.
- **"Which methods are idempotent?"** `GET`, `HEAD`, `PUT`, `DELETE` and `OPTIONS` by definition: several equal calls have the same effect as one. `POST` is not, and `PATCH` not necessarily. The second `DELETE` may answer 404 and is idempotent all the same, because the state stays equal.
- **"The response time is 80 ms, so the API is fast."** One request says little. Measure many, at realistic load, and look at the slowest percent.

### Which cases for a sign-in?

A favorite task: "How would you test `POST /login`?" Give an order to your answer:

1. **Good**: right data gives 200, a token or a cookie, and the token works.
2. **Wrong**: wrong password, unknown user. Both must give the **same** answer, or an attacker learns which users exist.
3. **Input**: empty fields, missing fields, very long texts, spaces, upper and lower case in the e-mail address.
4. **Security**: a limit after many attempts, no password in the answer or in the address, flags of the cookie, only HTTPS.
5. **State**: blocked account, expired password, sign-in twice at once.

### Reading a request aloud

Interviewers sometimes show a command and ask what is wrong with it. For example:

```bash
curl -X GET http://api.example.com/users?role=admin&active=true \
  -d '{"page": 2}' -H "Authorization: Bearer eyJhbGciOi..."
```

Go from left to right. The address is not quoted, so the shell cuts it at `&`. It uses `http`, so the token travels without encryption. A `GET` with a body has no defined meaning, and many servers and proxies ignore or refuse it, so the page belongs into the query. The content type is missing, and `-d` would announce a form. The token stands in the command and stays in the history. There is no time limit. Six findings in one line show more knowledge than any definition.

### Exercise

Scenario: a mobile team says that `GET /orders` is "sometimes slow". In Postman it always takes 90 ms. How do you go on?

### Solution

I ask when, for whom and with which data. My account may have three orders and theirs five thousand. I repeat the call with an account of the same size and with the same parameters and headers. Then I look at the server: the distribution of times for this address, the slowest one percent, and an example with its request id in the logs. I also measure the steps with curl from a slow network, since a phone opens new connections often, and DNS and TLS then count each time. The likely results are a missing page limit, a database query without an index, or many small requests on a slow network. I would say openly that 90 ms on my machine proves nothing.

### Exercise

Scenario: your team has 300 requests in a shared collection. The run in the build takes 25 minutes, is red every second day, and nobody looks at it any more. What do you do?

### Solution

First make the signal trustworthy again. I sort the failures of the last weeks by cause: shared data, order, time limits, real errors. I choose about 20 requests for the most important paths, make them independent with their own data, and let only these decide about the build. The rest runs at night without stopping anybody. Then I go through it by folder: cases about details of rules move into tests in the code of the service, doubles are deleted, and useful ones are repaired and come back into the main run. Each folder gets an owner. The goal is a run of a few minutes that is red only when something is broken.

### Exercise

Scenario: from the web page, `DELETE /orders/5` fails with a CORS error. In Postman it works, and `GET` works in the page too. What is the cause, and how do you prove it with curl?

### Solution

`DELETE` needs a preflight, and a simple `GET` does not. The server probably does not list `DELETE` in `Access-Control-Allow-Methods`, or it answers the `OPTIONS` request with 401 because it asks for a token there. I send the preflight with curl: `-X OPTIONS` with the headers `Origin` and `Access-Control-Request-Method: DELETE`. If the answer lacks the method or has status 401, the cause is proved. The repair belongs in the server or its gateway, since the browser sends the preflight without a token.

### Key points

- Explain HTTP first, and the buttons of a tool second.
- Order test cases: good, wrong, input, security, state.
- A slow request needs the same data and network before you judge it.
- A test run that nobody trusts must become small and reliable before it grows.

### Questions

Question: How would you test a sign-in endpoint?
Answer: The good case with a check that the token works, then wrong password and unknown user with the same answer, then missing and strange input. After that security: a limit on attempts, no secrets in answers or addresses, and correct cookie flags. Last, blocked accounts and parallel sign-ins.

Question: What does idempotent mean, and why does it matter for testing?
Answer: Several equal requests have the same effect on the server as one. I test it by sending the request twice and comparing the state. It matters because clients and proxies repeat requests after errors.

Question: Can a test that checks only the status code find most errors?
Answer: No. The server can return 200 with an empty list, wrong fields or an error in the body. I also check the important fields, the rules and the effect by reading the object again.

Question: What is your first step when somebody says "the API does not work"?
Answer: I ask for the exact request, the time and the answer, and repeat it with one command. Then I find the step that fails: name, connection, TLS, status or content. Only with a repeatable case do I look at the server.
