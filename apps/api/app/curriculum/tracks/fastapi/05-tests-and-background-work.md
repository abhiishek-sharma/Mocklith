---
title: Tests and background work
level: intermediate
---

## Testing endpoints and replacing dependencies
You can test every endpoint by hand on the docs page, once. After the tenth change nobody does it any more. Automatic tests do it in seconds. FastAPI makes them easy, because the test client calls the app inside the test process and dependencies can be exchanged.

### A first test file

The usual tool is **pytest**. It collects files named `test_*.py`, runs functions named `test_*`, and a plain `assert` states what must be true.

```python
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_unknown_book_gives_404():
    response = client.get("/books/999")
    assert response.status_code == 404
    assert response.json() == {"detail": "Book not found"}


def test_negative_price_is_refused():
    response = client.post("/books", json={"title": "Tides", "price": -1})
    assert response.status_code == 422
    assert response.json()["detail"][0]["loc"] == ["body", "price"]
```

Such a test goes through routing, validation, your code and the response model. It checks what a client sees, not how the inside is built. So it survives when you rebuild the inside.

The client has `get`, `post`, `put`, `patch`, `delete` and `request`. Useful arguments are `json=`, `params=`, `headers=`, `cookies=`, `data=` for forms and `files=`. By default it follows redirects. Turn that off with `follow_redirects=False` if you test the redirect itself.

### Overrides

A test should not need a real login or a real clock. Because the endpoint asks for these through `Depends`, a test can offer something else.

```python
from typing import Annotated

from fastapi import Depends, FastAPI, HTTPException
from fastapi.testclient import TestClient

app = FastAPI()


def current_user() -> dict:
    raise HTTPException(401, "Please sign in")


def current_hour() -> int:
    from datetime import datetime

    return datetime.now().hour


@app.get("/greeting")
def greeting(
    user: Annotated[dict, Depends(current_user)],
    hour: Annotated[int, Depends(current_hour)],
):
    return ("Good morning " if hour < 12 else "Hello ") + user["name"]


client = TestClient(app)
print(client.get("/greeting").status_code)

app.dependency_overrides[current_user] = lambda: {"name": "Mina"}
for hour in (9, 15):
    app.dependency_overrides[current_hour] = lambda: hour
    print(client.get("/greeting").json())
app.dependency_overrides.clear()
print(client.get("/greeting").status_code)
```

Output:
```text
401
Good morning Mina
Hello Mina
401
```

`dependency_overrides` is a dict on the app. The key is the original function, the same object that stands in `Depends`. The value is the replacement, a function and not its result. FastAPI looks at the parameters of the replacement, so a `lambda x: ...` would suddenly ask for a query parameter `x`.

Clear the overrides after each test. If you forget, the next test is signed in by accident and passes for the wrong reason.

### Fixtures

A **fixture** is a function that prepares something for tests. A test asks for it by name. Code after `yield` cleans up. Put shared fixtures in `tests/conftest.py`, where pytest finds them without an import.

```python
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import StaticPool, create_engine
from sqlalchemy.orm import Session

from app.db import Base, get_session
from app.main import app


@pytest.fixture
def session():
    engine = create_engine(
        "sqlite://",
        poolclass=StaticPool,
        connect_args={"check_same_thread": False},
    )
    Base.metadata.create_all(engine)
    with Session(engine) as session:
        yield session


@pytest.fixture
def client(session):
    app.dependency_overrides[get_session] = lambda: session
    with TestClient(app) as client:
        yield client
    app.dependency_overrides.clear()
```

Each test gets a new, empty database, so tests cannot disturb each other and may run in any order. The test and the endpoint share the session. The test can add rows first and look at the database afterwards.

```python
def test_order_reduces_stock(client, session):
    book = Book(title="Tides", stock=2)
    session.add(book)
    session.commit()

    response = client.post("/orders", json={"book_id": book.id})

    assert response.status_code == 201
    session.refresh(book)
    assert book.stock == 1
```

### SQLite or the real database?

SQLite in memory is fast and needs no setup. But it accepts things that PostgreSQL refuses, has other types and other locking. If you use PostgreSQL in production, run at least the tests of your queries against a real PostgreSQL, for example in a container that the build starts. A common pattern keeps one database for all tests: each test runs in a transaction that is rolled back at the end.

### What to test

For each endpoint think of these cases: the normal one, wrong input at the borders, no login, the wrong user, a missing object, and a conflict. Pure rules, such as a price calculation, are better tested directly as functions, without HTTP. Those tests are shorter and point to the exact place.

`pytest.mark.parametrize` runs one test with many inputs:

```python
@pytest.mark.parametrize("price", [0, -1, "cheap", None])
def test_bad_prices(client, price):
    response = client.post("/books", json={"title": "Tides", "price": price})
    assert response.status_code == 422
```

### When a test itself must await

`TestClient` is used from normal `def` tests, also for async endpoints. If the test must await something of its own, for example an async session, write an async test and use the async client of `httpx`:

```python
@pytest.mark.anyio
async def test_books():
    transport = httpx.ASGITransport(app=app)
    base = "http://test"
    async with httpx.AsyncClient(transport=transport, base_url=base) as client:
        assert (await client.get("/books")).status_code == 200
```

This client does not run the lifespan. Newer versions of the library are published under the name `httpx2`, with the same calls.

### Exercise

`POST /orders` sends a mail through the dependency `get_mailer`, which returns an object with a method `send(to, text)`. Write a test that checks that exactly one mail goes to the buyer, without sending any.

### Solution

```python
class FakeMailer:
    def __init__(self):
        self.sent = []

    def send(self, to, text):
        self.sent.append(to)


def test_buyer_gets_one_mail(client):
    mailer = FakeMailer()
    app.dependency_overrides[get_mailer] = lambda: mailer
    client.post("/orders", json={"book_id": 1, "email": "mina@example.com"})
    assert mailer.sent == ["mina@example.com"]
```

The fake records calls. The lambda always returns the same object, so the test can look at it afterwards. Creating `FakeMailer()` inside the lambda would give the endpoint another object than the test sees.

### Key points

- `TestClient` tests routing, validation, code and response model together, without a server.
- `app.dependency_overrides[original] = replacement` swaps a dependency. Clear it after each test.
- Give each test its own empty database, or roll back after each test.
- Test the refusals as well as the success.

### Questions

Question: How do you test an endpoint that needs a signed-in user, without a real login?
Answer: Override the dependency that returns the current user with a function that returns a test user. The endpoint stays unchanged. Keep a few tests with the real check too, for a missing and a wrong token.

Question: What is the key in dependency_overrides, and which mistake is common?
Answer: The key is the original dependency function itself, and the value is another callable. People use the result or a copy imported under another object, so nothing is replaced. Another mistake is forgetting to clear the overrides, which leaks into later tests.

Question: What is the risk of testing with SQLite when production uses PostgreSQL?
Answer: They differ in types, constraints, locking and SQL features, so a test can pass while the real query fails. Use SQLite for quick tests of logic at most, and run the database tests against the real product.

Question: A test should see a 500 answer, but the exception appears in the test instead. Why?
Answer: The test client raises unexpected server errors by default, so that you see the traceback. Create it with raise_server_exceptions=False to get the 500 response.

## Background tasks and job queues
A user places an order. The app must save it, send a mail and make a PDF. The mail server needs three seconds. Should the user wait? No: answer first, and do the rest later. The question is where "later" happens.

### BackgroundTasks

FastAPI can run a function after the response was sent.

```python
from fastapi import BackgroundTasks, FastAPI
from fastapi.testclient import TestClient

app = FastAPI()


def write_audit(line: str) -> None:
    print("audit:", line)


@app.post("/feedback", status_code=202)
def feedback(text: str, tasks: BackgroundTasks):
    tasks.add_task(write_audit, f"{len(text)} characters")
    print("endpoint done")
    return {"status": "received"}


print(TestClient(app).post("/feedback?text=nice").json())
```

Output:
```text
endpoint done
audit: 4 characters
{'status': 'received'}
```

Pass the function and its arguments apart, without calling it. A `def` function runs in the thread pool, and an `async def` function on the event loop. The same rule as for endpoints holds: do not block the loop.

Two more details. Tasks run one after the other, and if one raises, the later ones do not run. And do not hand a database object from the request to a task. Pass the id, and let the task open its own session. The object may be out of date or no longer usable.

### Why this is not enough for important work

The task lives in the memory of the web process.

- If the process restarts, for example at a deployment or a crash, the task is **lost**, and nobody knows.
- There is no second try when the mail server is down.
- A heavy task takes the processor and threads from other requests.
- You cannot see what waits or what failed.

So use it for small things that may be lost: a statistic, clearing a cache, a log line.

### A queue with workers

Work that must happen goes to a **job queue**. The web app writes a message such as "send receipt for order 17" to a store outside the process, for example Redis, RabbitMQ or a database table. A separate program, the **worker**, takes messages and does the work. Common libraries are Celery, RQ, Dramatiq, and arq for async code.

```python
from celery import Celery

queue = Celery("shop", broker="redis://localhost:6379/0")


@queue.task(
    autoretry_for=(ConnectionError,),
    retry_backoff=True,
    max_retries=5,
    acks_late=True,
)
def send_receipt(order_id: int) -> None:
    with SessionLocal() as session:
        order = session.get(Order, order_id)
        if order.receipt_sent:
            return
        mailer.send(order.email, render_receipt(order))
        order.receipt_sent = True
        session.commit()
```

After a `ConnectionError` the task is tried again up to five times, with growing pauses. `acks_late` removes the message only when the work is finished. The endpoint calls `send_receipt.delay(order.id)` and returns. The workers start with `celery -A app.jobs worker`, on as many machines as you like.

### Jobs run twice

Most queues promise **at least once**. If a worker dies after sending the mail but before reporting success, the message comes back, and another worker does it again. So a job must be **idempotent**: running it twice has the same effect as once. The check of `receipt_sent` does most of it. A small gap remains between the mail and the commit. For payments, pass an idempotency key to the payment service, so that the service itself ignores the repetition.

### Do not enqueue too early

```python
session.add(order)
session.flush()
send_receipt.delay(order.id)
session.commit()
```

The worker is fast. It may look for the order before the commit and find nothing. Or the commit fails, and a receipt goes out for an order that does not exist. Commit first, and enqueue then.

One gap stays: the process may die between the commit and `delay`. If that is not acceptable, use an **outbox**. In the same transaction as the order, write a row "receipt wanted" into a table. A small program reads this table and puts the jobs into the queue. The order and the row are saved together or not at all.

### Telling the client about long work

A report that takes two minutes should not hold a request open. Proxies cut long requests, and a reload starts the work again. Use this pattern:

1. `POST /exports` creates a row with the status `waiting`, enqueues the job and answers 202 with the id and a `Location` header.
2. The worker sets the status to `running`, then `done` or `failed`.
3. `GET /exports/17` shows the status, and a link to the file at the end.

The client asks every few seconds, or it gets a message through a server-sent event or a webhook.

### Work on a schedule

"Delete old carts every night" needs a scheduler: a cron job, the scheduler of your platform, or the one of the queue library, such as Celery beat. Do not start a loop in the lifespan of the web app. With four workers it runs four times.

### Exercise

For each task choose `BackgroundTasks` or a queue, with a reason: 1. count a page view, 2. charge a card after the order, 3. shrink a video, 4. refresh a cached list of categories.

### Solution

1. `BackgroundTasks`, since one lost view does not matter. 2. A queue, with an idempotency key, because it must happen exactly once in effect and needs new tries. 3. A queue, because it is heavy and would slow the web process for minutes. 4. `BackgroundTasks`, because it is short, and a lost refresh only means that the cache is refilled later.

### Key points

- `BackgroundTasks` runs after the response in the same process. A restart loses it.
- Important or heavy work belongs in a queue with separate workers.
- Jobs may run more than once, so make them idempotent.
- Commit first, then enqueue, and pass ids instead of objects.

### Questions

Question: When is BackgroundTasks not good enough?
Answer: When the work must not be lost, needs new tries or takes long. The task lives in the web process, so a restart loses it without a trace. Use a queue with separate workers for that.

Question: What does "at least once" mean for the code of a job?
Answer: The same job can be delivered twice, for example when a worker dies just before it reports success. The job must check whether the work is already done, or use a unique key, so that a second run does no harm.

Question: Workers sometimes report that the order does not exist, although it appears a moment later. Why?
Answer: The job was put into the queue before the transaction was committed, and the worker was faster. Enqueue after the commit, or use an outbox table that is written in the same transaction.

Question: How do you design an endpoint for a report that takes two minutes?
Answer: POST creates a job and answers 202 with an address for its status. A worker makes the report. The client reads the status until it is done and then downloads the result.
