---
title: Beyond the unit
level: intermediate
---

## Integration tests and the test pyramid
Every part works alone, and the product still fails. The shop sends the price in cents, the payment service reads euros. The query has a typing error, but the test used a mocked database that never read the query. Unit tests cannot find such faults, because the faults are **between** the parts. For this you need tests of a larger size.

### The sizes

| Size | What runs | Finds | Typical time |
|---|---|---|---|
| Unit | a function or a few classes | wrong logic, wrong boundaries | milliseconds |
| Integration | your code and a real neighbor, such as a database | wrong queries, formats, configuration | parts of a second to seconds |
| End to end | the whole system, used like a user does | broken wiring, missing steps in a flow | seconds to minutes |

An **integration test** checks one joint: your repository class with a real database, your client with a real HTTP server, two modules together. It is not a test of everything at once. The narrower the joint, the easier it is to find the cause of a failure.

Here is a small one. The class under test and a real SQLite database work together:

```python
import sqlite3


class Loans:
    def __init__(self, db):
        self.db = db

    def overdue(self, today):
        rows = self.db.execute(
            "SELECT book FROM loan WHERE due < ? AND returned = 0 ORDER BY due",
            (today,),
        )
        return [book for (book,) in rows]


db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE loan (book TEXT, due TEXT, returned INTEGER)")
db.executemany(
    "INSERT INTO loan VALUES (?, ?, ?)",
    [
        ("Atlas", "2031-05-01", 0),
        ("Birds", "2031-04-20", 0),
        ("Cooking", "2031-04-01", 1),
        ("Dance", "2031-05-02", 0),
    ],
)
assert Loans(db).overdue("2031-05-02") == ["Birds", "Atlas"]
print("passed")
```

Output:
```text
passed
```

The four rows were chosen with care: two late ones in the wrong order, one that was returned, and one that is due exactly on the day. A mocked database would have accepted any text as a query. This test finds a wrong column, a wrong comparison and a missing `ORDER BY`.

### The pyramid

A common picture is a pyramid: **many** unit tests at the bottom, **fewer** integration tests in the middle, a **small number** of end to end tests at the top. The reason is cost. A larger test is slower, needs more setup, fails for more reasons that are no bugs, and says less about the place of the fault. But it gives more confidence that the real thing works.

The opposite shape has the name ice cream cone: hundreds of slow tests through the browser and almost no unit tests. The build then takes an hour, something is always red, and people press "run again".

The pyramid is a rule of thumb, not a law. The right mix follows from where the risk is:

- A library for tax rules is mostly logic. Nearly all of its tests are unit tests.
- A service that moves data between a queue and a database has little logic. Unit tests with mocks would prove almost nothing, so put the weight on integration tests.
- A web interface profits from tests of components with a simulated page, plus a few real browser tests.

### Test each risk at the lowest level that can catch it

A shipping rule with twelve cases does not need twelve browser tests. Test the twelve cases as unit tests, and use one browser test to show that the shipping costs appear on the page at all. When an end to end test finds a bug, ask whether a smaller test could have found it. If yes, add the smaller one.

### Practical points

Keep slow tests in a separate folder or mark them, so that developers run the fast ones after each change and the build server runs all. Use the same version of the database as in production. And give an integration test few jobs: if it needs seven services to start, it is an end to end test with another name.

### Exercise

At which level do you test each point? (a) A voucher gives 10 percent only on orders from 30. (b) Vouchers are read correctly from the database. (c) A customer can enter a voucher and pay. (d) The payment service answers with the fields that your client expects.

### Solution

(a) Unit tests at 29.99, 30 and with no voucher. (b) An integration test of the repository with a real database. (c) One end to end test through the browser with a test account of the payment service. (d) An integration test of the client, or a contract test, which a later lesson explains. Point (a) should not be tested again in (c). There, one valid voucher is enough.

### Key points

- Unit tests cannot find faults between parts, so you need some integration tests.
- A narrow integration test checks one joint with the real neighbor.
- The pyramid says many small tests, fewer medium ones and few large ones, because large tests are slow and vague.
- Test each risk at the lowest level that can really catch it.

### Questions

Question: What is the difference between a unit test and an integration test?
Answer: A unit test checks one piece of logic without slow or outside parts. An integration test checks that my code works with a real neighbor, such as a database or another module. The first finds wrong logic, the second wrong queries, formats and configuration.

Question: Explain the test pyramid and its reason.
Answer: Many unit tests, fewer integration tests and only a few end to end tests. Larger tests are slower, less stable and less exact about the cause, so I use them only for what smaller tests cannot show. It is a rule of thumb, and a service with little logic may need more integration tests than unit tests.

Question: A service mostly runs database queries and has little logic. Why might unit tests with a mocked database be the wrong focus?
Answer: The main risk is in the queries and the schema, and a mocked database never runs them. The tests would only confirm that calls were made as written. Integration tests against the real database engine find wrong queries, types and missing columns.

Question: The end to end suite takes 50 minutes and often fails without a reason. What do you do?
Answer: I look at what each test really checks. Rules and boundaries move down to unit tests, and checks of the interface between services move to integration or contract tests. At the top I keep only the few journeys that matter most and fix the causes of their instability. That makes the build faster and the failures believable.

## Testing code that uses a database
Database code fails in ways that a mock never shows: a wrong join, a missing index on a unique column, a date that comes back as text. So you want a real database in the tests. Then three questions come up. Which database? How does each test get a clean state? And how does it stay fast?

### Which database

Use the **same engine and version** as in production. An in memory SQLite database is tempting because it starts at once, but it is another product. It accepts text in a number column, handles dates differently and does not know many functions of PostgreSQL. Tests then pass although production fails, or the other way around. SQLite is right when production uses SQLite. In this lesson it stands in for any database so that you can run the examples.

The usual way today is a **container**: a script or a library starts the real database in a container for the test run and removes it at the end. On the build server it is a service next to the job. Create the schema with your real **migrations**, so that these are tested as well.

### A clean state for each test

There are three common methods:

| Method | Speed | Remarks |
|---|---|---|
| Transaction that is rolled back | fastest | the code under test must not need its own separate commit |
| Empty all tables before each test | medium | works with commits, slower with many tables |
| A new database for each test | slowest | complete isolation, useful for tests of migrations |

The transaction method works like this:

```python
import sqlite3

db = sqlite3.connect(":memory:", isolation_level=None)
db.execute("CREATE TABLE users (email TEXT UNIQUE, name TEXT)")


def in_transaction(test):
    db.execute("BEGIN")
    try:
        test(db)
        print(test.__name__, "passed")
    finally:
        db.execute("ROLLBACK")


def test_add(db):
    db.execute("INSERT INTO users VALUES ('a@example.com', 'Ana')")
    assert db.execute("SELECT COUNT(*) FROM users").fetchone()[0] == 1


def test_email_is_unique(db):
    db.execute("INSERT INTO users VALUES ('a@example.com', 'Ana')")
    try:
        db.execute("INSERT INTO users VALUES ('a@example.com', 'Bo')")
        raise AssertionError("the second user was accepted")
    except sqlite3.IntegrityError:
        pass


in_transaction(test_add)
in_transaction(test_email_is_unique)
print("rows left:", db.execute("SELECT COUNT(*) FROM users").fetchone()[0])
```

Output:
```text
test_add passed
test_email_is_unique passed
rows left: 0
```

`isolation_level=None` tells the Python module not to start transactions by itself, so `BEGIN` and `ROLLBACK` are ours. Both tests insert the same email, and they do not disturb each other, because everything is undone. The method has a limit: another connection, for example that of a web server running next to the test, does not see rows that were never committed. In this case, empty the tables instead.

Clean **before** a test and not after it, when you use the second method. If a test crashes, its rows remain, and you can look at them. The next test starts clean anyway.

### Data for each test

Each test inserts the few rows that it needs, through a factory. Do not rely on rows that another file has inserted. Fixed reference data, such as a list of countries, may be loaded once, because no test changes it.

Avoid checks on generated IDs. `assert user.id == 1` breaks as soon as another test inserts a user before, since a rollback often does not reset the counter.

### What to test

- Queries with conditions, joins, grouping and sorting, with rows that must **not** appear in the result as well.
- Rules that the database enforces: unique, foreign key, not null.
- Mapping: does a date, a decimal number, an empty value come back as it went in?
- Migrations: run all of them on an empty database, and run a risky one on a database with old data.
- That a failure in the middle of several changes leaves nothing half done.

### Exercise

A test inserts one paid order and checks that `paid_orders()` returns one row. It passes. Which mistake in the query would it not find, and how do you improve the data?

### Solution

If the query forgets the condition and returns all orders, the test still passes, because the only row is a paid one. Insert a paid order, an unpaid one, and one that was paid and then refunded, and check exactly which ones come back. Every condition in a query needs a row that it keeps out.

### Key points

- Test against the same database engine and version as in production, usually in a container.
- A transaction with a rollback gives each test a clean state quickly.
- Every condition of a query needs a row that must not appear.
- Do not depend on generated IDs or on rows from other tests.

### Questions

Question: Why is it risky to test with SQLite when production uses PostgreSQL?
Answer: They are different products. Types, date functions, locking and many features differ, so a query can work in one and fail in the other. I use the same engine in a container, which starts in a few seconds and also tests my migrations.

Question: How do you keep database tests independent of each other?
Answer: Each test runs in a transaction that is rolled back, or all tables are emptied before each test. Every test inserts its own rows. If tests run in parallel, each worker process gets its own database or schema.

Question: When does the rollback method not work?
Answer: When the code under test uses another connection or must really commit, for example a web server in its own process or code that tests locking between two sessions. Uncommitted rows are invisible there. Then I empty the tables before each test.

Question: What makes good test rows for a query?
Answer: Rows that should be found and, for every condition, at least one row that differs only in this condition and must not be found. I insert them in an order that is not the expected one, so that a missing ORDER BY is visible.

## Testing HTTP services and clients
Two kinds of code deal with HTTP. A **server** receives requests and answers them. A **client** calls the service of somebody else. Both need tests, and the problems are different.

### Testing your own server

Most web frameworks have a test client. It sends a request directly to your application, without a network and without a running server. It covers routing, reading the input, the logic and the shape of the answer, in milliseconds.

```python
from flask import Flask, jsonify, request

app = Flask(__name__)
rooms = {"blue": 4}


@app.post("/bookings")
def book():
    data = request.get_json()
    if data.get("room") not in rooms:
        return jsonify(error="unknown room"), 404
    if data.get("people", 0) > rooms[data["room"]]:
        return jsonify(error="too many people"), 422
    return jsonify(room=data["room"], status="booked"), 201


client = app.test_client()
for body in (
    {"room": "blue", "people": 4},
    {"room": "blue", "people": 5},
    {"room": "red", "people": 1},
):
    answer = client.post("/bookings", json=body)
    print(answer.status_code, answer.get_json())
```

Output:
```text
201 {'room': 'blue', 'status': 'booked'}
422 {'error': 'too many people'}
404 {'error': 'unknown room'}
```

For each endpoint, think of these cases: the good one, invalid input, a thing that does not exist, no login, a login without permission, and the same request sent twice. Check the status code, the important fields of the body, and the effect, for example that the booking can be read afterward. Do not compare the entire body including times and generated IDs.

Test the permission cases with special care. "User A must not read the invoice of user B" is a test that no happy path covers, and forgetting it leads to serious data leaks.

### Testing a client

Now your code calls a service of another team. In unit tests you do not want to depend on it: it may be slow, cost money, or be down. There are two ways to replace it. Replace your own small client class with a double, as in the chapter about doubles. Or start a **fake server** inside the test, which is closer to reality, because the real HTTP library runs too.

```python
import json
import threading
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, HTTPServer


class FakeRates(BaseHTTPRequestHandler):
    def do_GET(self):
        ok = self.path == "/rates/EUR"
        self.send_response(200 if ok else 503)
        self.end_headers()
        self.wfile.write(json.dumps({"rate": 0.9} if ok else {}).encode())

    def log_message(self, *args):
        pass


def rate(base_url, currency):
    try:
        with urllib.request.urlopen(f"{base_url}/rates/{currency}", timeout=2) as r:
            return json.load(r)["rate"]
    except urllib.error.HTTPError as error:
        return f"unavailable ({error.code})"


server = HTTPServer(("127.0.0.1", 0), FakeRates)
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_port}"
print(rate(url, "EUR"), "|", rate(url, "INR"))
server.shutdown()
```

Output:
```text
0.9 | unavailable (503)
```

Port 0 asks the system for any free port, so parallel tests do not collide. The address of the service is a parameter, and this makes the test possible at all. Libraries offer the same with less code.

With a fake you can test what the real service rarely shows you: status 500, a timeout, an answer with broken JSON, a missing field, "too many requests". This is where clients usually fail in production.

### Contract tests

Every fake contains your **belief** about the other service. If the real one renames a field, your tests stay green. A **contract test** closes this gap. The consumer writes down which requests it sends and which fields it needs. The provider runs this list against its real service in its own build. If the provider removes a field that somebody needs, its build turns red **before** the release. Tools exist for this. A simple version is to check your fake answers against the published API description, plus one small nightly test against the real test environment.

### Exercise

Your client retries when the service answers with 503. Which tests do you write with a fake server?

### Solution

- 503 twice, then 200: the result is right, and the server saw three requests.
- 503 every time: the client gives up after the agreed number of tries and reports a clear error.
- 400: no retry, because the same wrong request will fail again. The server saw one request.
- A slow answer: the client stops waiting after its time limit.
- A `POST` that creates something: is it retried at all? If yes, it needs a key against duplicates.

The pause between tries should be a parameter, so that the tests do not wait.

### Key points

- Test your server through the test client of the framework: status, body and effect.
- Do not forget the cases without permission.
- A fake server on a free port tests a client together with its HTTP library, including errors and timeouts.
- A contract test checks that both sides still agree, which a fake alone cannot show.

### Questions

Question: Which cases do you test for an endpoint that creates an order?
Answer: A valid request with status 201 and the order readable afterward, missing and invalid fields, an unknown product, no login, a login of the wrong user, and the same request sent twice. I check the status, the important fields and the effect in the store.

Question: What is a contract test?
Answer: It checks that a consumer and a provider agree about requests and answers. The consumer records what it sends and needs, and the provider verifies this against its real service in its own build. So a breaking change is found before the release and without starting both systems together.

Question: Your tests with a faked service pass, but the integration fails in production. How is this possible, and how do you prevent it?
Answer: The fake returns what I believed, and the real service behaves differently, for example with another field name or date format. I add contract tests or check the fake answers against the published API description, and run a small set of tests against the provider's test environment regularly.

Question: How do you test timeouts in an HTTP client?
Answer: With a fake server that answers late or not at all, and a very short time limit passed to the client in the test. I check that the client gives up in time and reports a clear error. The limit must be a parameter, or the test would have to wait for the real one.

## End to end and acceptance tests
At some point you want to know whether a customer can really buy something. An **end to end test** starts the whole system and uses it from outside, through the browser or the public API. It is the most realistic test and also the most expensive one. So the question is not how to write many, but which few.

### Choosing the journeys

Write down what must never be broken. For a shop: find a product, put it in the cart, pay, see the order. For a bank: sign in, see the balance, make a transfer. This list usually has five to fifteen entries. Each becomes **one** test that goes through the journey once. All variants, such as a refused card or an empty field, belong to smaller tests, unless a variant is itself vital.

### What makes them hard

- **Data.** The test needs a user and products. Let it create its own through the API, with unique names. Tests that share the account "test1" disturb each other.
- **Time.** Pages load, queues work in the background. Wait for a condition with a limit, never with a fixed pause.
- **Other systems.** Use the test account of the payment provider or a fake one. Never real cards or real mails.
- **Selectors.** Find elements by role, label or a test ID, not by their position in the page.
- **The environment.** It should be created by a script and look like production in all that matters.

```python
def wait_until(check, tries=50, sleep=lambda: None):
    for _ in range(tries):
        if check():
            return
        sleep()
    raise TimeoutError("the condition did not become true")


statuses = iter(["new", "new", "paid"])
seen = []


def order_is_paid():
    seen.append(next(statuses))
    return seen[-1] == "paid"


wait_until(order_is_paid)
print(seen)
```

Output:
```text
['new', 'new', 'paid']
```

This small function is the heart of stable tests on real systems. It asks again and again and goes on as soon as the answer is right. Tools for browser tests have it built in.

### When one fails

An end to end test says "buying does not work" and not why. So it should collect evidence at the moment of the failure: a screenshot, the page, the log of the browser and the ID of the request, so that you can search the logs of the server. Without evidence, people press "run again", and the test loses its value.

### Acceptance tests in plain language

An **acceptance test** answers the question whether a requirement is fulfilled in the eyes of the customer. Teams often agree on examples before the work begins. The usual form is given, when, then:

```text
Feature: Vouchers

  Scenario: An expired voucher is refused
    Given a voucher that expired yesterday
    And a cart with a total of 40
    When the customer uses the voucher
    Then the message "This voucher has expired" is shown
    And the total is still 40
```

This format is called **Gherkin**. Tools such as Cucumber or behave read the file and run a piece of code for each line. The value is in the conversation: somebody asks "what if it expires today at noon?" before the code exists. If only developers read these files, the extra layer costs more than it gives, and normal tests with good names are enough.

Write scenarios about **what** and not about **how**. "When the customer uses the voucher" stays true for years. "When I click the third button and type into #v-code" breaks with the next design, and no business person wants to read it. An acceptance test also does not have to go through the browser. The voucher rule can be checked directly through the API or the domain code.

### Exercise

An online school has these functions: sign up, search courses, buy a course, watch a lesson, change the profile picture, write a review, download an invoice. Choose three end to end tests.

### Solution

Sign up and buy a course, because without it there is no business. Sign in and watch a lesson of a course that you own, because it is what customers pay for. Download the invoice, perhaps, because it connects payment, data and files, and the law may demand it. Reviews and the profile picture are annoying when broken but not critical, so test them at a lower level. The search has many variants and belongs to integration tests.

### Key points

- Choose the few journeys that must never break, and test each of them once.
- Let each test create its own data, and wait for conditions instead of pausing.
- Collect a screenshot, logs and request IDs when a test fails.
- Given, when, then is useful when it helps people to agree on examples.

### Questions

Question: Why should there be only a few end to end tests?
Answer: They are slow, need a complete environment, fail for many reasons that are not bugs, and do not say where the fault is. I use them to show that the most important journeys work as a whole. The variants are tested faster and more exactly at lower levels.

Question: What is behavior driven development?
Answer: Business people, testers and developers agree on concrete examples before the work begins, often written as given, when, then. These examples can become automated tests. The main gain is the shared understanding, not the tool.

Question: Which data do your end to end tests use?
Answer: Each test creates what it needs, for example a new user and a product through the API, with unique names. So tests can run in parallel and repeatedly. I do not share accounts between tests and never use real customer data.

Question: An end to end test fails about once in ten runs. What do you do first?
Answer: I collect evidence from a failed run, such as the screenshot, the network calls and the server log, and compare it with a good run. Usual causes are a missing wait, shared data or a real race in the product. Simply running it again until it passes would hide a possible bug.
