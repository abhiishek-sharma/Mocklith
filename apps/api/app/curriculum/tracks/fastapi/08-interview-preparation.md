---
title: Interview preparation
level: advanced
---

## Tricky snippets and what they do
Interviewers like short pieces of code with one hidden problem. The skill is to say what happens, why, and how to repair it. Cover the answers and try each one first. The answers use what you learned in the earlier lessons.

### A missing default

```python
@app.get("/search")
def search(q: str | None): ...
```

A call without `q` gives 422. The type allows `None`, but the parameter has no default, so it is required. Write `q: str | None = None`.

### A dict that everybody shares

```python
from fastapi import FastAPI
from fastapi.testclient import TestClient

app = FastAPI()


@app.get("/cart")
def add(item: str, cart: list[str] = []):
    cart.append(item)
    return cart


client = TestClient(app)
print(client.request("GET", "/cart?item=tea").json())
print(client.request("GET", "/cart?item=ink").json())
```

Output:
```text
['tea']
['ink']
```

In plain Python the list would grow with each call, because a default is created once. FastAPI copies the default for each request, so here nothing is shared. Two other things are wrong. A plain `list` parameter is a **request body**, which a GET request should not have. And a module-level variable, unlike the default, really is shared by all users of this process.

### An await that is missing

```python
@app.get("/profile")
async def profile(session: SessionDep):
    user = session.get(User, 1)
    return {"name": user.name}
```

With an async session, `session.get` returns a coroutine, an object that has not run yet. It has no attribute `name`, so the client gets 500, and the log warns that the coroutine was never awaited. Write `await session.get(User, 1)`.

### Catching too much

```python
def get_session():
    session = SessionLocal()
    try:
        yield session
    except Exception:
        session.rollback()
```

Two mistakes. The session is never closed, and the exception ends here. Even an `HTTPException(404)` from the endpoint is swallowed, and the client gets 500. Add `raise` and a `finally` with `close()`, or use `with`.

### Which endpoint answers?

```python
from fastapi import FastAPI
from fastapi.testclient import TestClient

app = FastAPI()


@app.get("/items/{name}")
def by_name(name: str):
    return "by name"


@app.get("/items/latest")
def latest():
    return "latest"


print(TestClient(app).get("/items/latest").json())
```

Output:
```text
by name
```

The first declared path that fits wins. No warning is shown. Put the fixed path first.

### The order of cleanup

```python
from typing import Annotated

from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient

app = FastAPI()


def outer():
    print("open outer")
    yield
    print("close outer")


def inner(before: Annotated[None, Depends(outer)]):
    print("open inner")
    yield
    print("close inner")


@app.get("/", dependencies=[Depends(inner)])
def home():
    print("endpoint")


TestClient(app).get("/")
```

Output:
```text
open outer
open inner
endpoint
close inner
close outer
```

`inner` depends on `outer`, so `outer` opens first and closes last, like nested `with` blocks.

### A model that says too much

```python
@app.get("/users/{user_id}")
def read_user(user_id: int, session: SessionDep):
    return session.get(User, user_id)
```

Without a response model, FastAPI turns the whole object into JSON, including the password hash. There is also no check for a missing user, and none that the caller may see this one. Three holes in one line.

### Blocking in disguise

```python
@app.post("/thumbnails")
async def thumbnail(file: UploadFile):
    image = Image.open(file.file)
    image.thumbnail((200, 200))
    ...
```

There is no `sleep` and no `requests`, so it looks harmless. But decoding an image takes processor time and holds the event loop. Use `def`, so it runs in a thread. The image library does its heavy work in C and may release the interpreter lock there. For large volumes use a worker.

### Truth in the answer

```python
@app.post("/orders")
def create_order(data: OrderIn):
    try:
        return service.create(data)
    except Exception as error:
        return {"error": str(error)}
```

The status is 200 even when it failed. Clients, monitoring and caches believe that all is well. The text of the exception can show table names or paths. Raise errors with a real status, and let unknown ones become a 500 with the details in the log.

### Exercise

What is wrong here? The endpoint should count its calls, and it runs with four workers.

```python
hits = 0


@app.get("/hits")
def count():
    global hits
    hits += 1
    return hits
```

### Solution

Each worker has its own `hits`, so a client sees numbers that jump up and down. All are lost at a restart. In addition, `def` endpoints run in several threads, and `hits += 1` reads, adds and writes in separate steps, so two threads can lose a count. A lock repairs only the last point. A shared counter belongs in Redis (`INCR`) or in the database (`UPDATE ... SET hits = hits + 1`).

### Key points

- Say what happens, then why, then the repair, then how a test would have caught it.
- `X | None` without a default is still required.
- State in a module is shared by all requests of one process, and by no other process.
- Always ask of an endpoint: who may call it, what does it leak, and does it block?

### Questions

Question: What is the first thing you look at when you review a FastAPI endpoint?
Answer: Whether it checks who may access this object, since a missing check looks like working code. Then the response model, blocking calls in async functions, the number of queries, and the borders of the input.

Question: Why does this endpoint return 500 and "coroutine was never awaited" in the log?
Answer: An async function was called without await. The call only creates a coroutine object, and the code then uses it like the result. Add the await, and turn on a type checker or linter that finds this.

Question: Are module-level variables a problem in FastAPI?
Answer: Constants and shared clients are fine. Data that changes is a problem: all requests of the process share it, threads can overlap, other workers do not see it, and a restart loses it. Use a database or Redis.

Question: How would you explain the difference between FastAPI and Flask or Django in one minute?
Answer: FastAPI is for APIs: types give validation and documentation, and it is async from the ground up. Flask is a small synchronous core that you extend as you like. Django brings an ORM, an admin, users and templates, so it suits data-driven sites. The choice depends on what you need ready-made and on what the team knows.

## Scenario questions with full answers
In the longer part of an interview you get a situation and must think aloud. Ask for missing facts first, name the choices, pick one and say what it costs. The following scenarios show the form of a strong answer.

### "Our API became slow last week"

Do not start with solutions. A good order:

1. **Narrow it down.** All endpoints or one? All users? Since a release, or slowly growing? Metrics by path and the list of deployments answer this.
2. **Split a slow request.** Traces or logs show the time in the database, in outside calls and in Python.
3. **Match the pattern.** All endpoints slow together, even the health check: a blocking call in async code, or a full thread pool. One list endpoint slower each week: missing index or N+1. Waits without slow queries: the connection pool.
4. **Repair and prove it** with the same measurement, and add a test or an alarm.

If the cause came with a release, go back to the last version first and search afterwards. Users matter more than your curiosity.

### "Design an API for sending 100 000 newsletters"

`POST /campaigns` stores the campaign and answers 202 with its address. It does not send anything itself. A worker splits the list into batches of, say, 500 and puts one job per batch in the queue. Each job sends its mails and marks each receiver as done in the database, so a repeated job skips those who already got it.

The mail provider allows only so many mails per second, so the workers share a rate limiter in Redis. `GET /campaigns/7` shows sent, failed and waiting. A cancel sets a flag that each job checks before it starts. Say what happens if the provider is down for an hour: jobs are tried again with growing pauses, and after a day they are marked as failed.

### "How do you add users of other companies to our system?"

This is about **tenants**: each company must see only its own data. The simple design is a column `company_id` in each table. The dependency `current_user` gives the company, and every query filters by it. The danger is one forgotten filter.

So do not rely on memory. Put the queries behind functions that always take the company, turn on row level security in PostgreSQL as a second guard, and write tests in which company A asks for objects of company B in every endpoint. Separate schemas or databases per company isolate better, but migrations and connections cost much more. Choose them for a few large customers with strict demands.

### "We must change a field that mobile apps use"

Old apps stay on phones for months. So add the new field next to the old, and fill both. Mark the old one with `deprecated=True`, which shows in the docs. Measure how many calls still come from old versions, for example by a version header. Remove the old field only when the number is small, and after an announced date. If the meaning of the whole resource changes, include a second router under `/v2`, and let both call the same service.

### "How would you structure the code for ten developers?"

Packages by subject, each with router, schemas, models and service. A package may use another only through its service functions, not its tables. Shared things such as the session, the user and errors live in one small core package. A linter rule checks the imports. One set of conventions for paging, errors and names, because clients see one API and not ten teams. Start as one application. Split a part into its own service only when it needs its own scaling or its own release rhythm, since every network border adds failures.

### Quick answers to have ready

| They ask | Say in one sentence |
|---|---|
| Why FastAPI? | types give validation, editor help and docs from one source |
| What does `Depends` do? | FastAPI calls the function, fills its parameters and passes the result, once per request |
| `def` or `async def`? | `async def` only if everything slow in it is awaited |
| Where do you commit? | in the service, before the response is sent |
| 401, 403, 404, 409, 422? | unknown caller, not allowed, not there, clash with the state, wrong input |
| How do you test login? | override the dependency, plus a few tests with real tokens |
| `BackgroundTasks` or queue? | the queue when losing the work would matter |
| How many workers? | about one per core, or one per container, then measure |

### Exercise

"A partner calls our `POST /payments`. Sometimes their connection drops, and they call again. Two customers were charged twice. What do you do?" Write your answer in five or six sentences.

### Solution

First I would refund the two customers and find other doubles with a query for the same customer, amount and minute. The cause is that the partner cannot know whether the first call worked, so repeating is reasonable, and our endpoint must be safe for it. I would accept an `Idempotency-Key` header, stored with a unique constraint in the same transaction as the payment. If the key comes again, the endpoint returns the stored answer and charges nothing, and if it comes with other data, it answers 422. I would make the header required for this endpoint after a period in which both ways work, and pass a key on to the payment provider as well. A test sends the same request twice, also in parallel, and expects one payment.

### Key points

- Ask for facts, name choices, pick one, and say what it costs.
- Slow system: narrow down, split the request, repair, prove.
- Large work: accept with 202, use a queue, make jobs repeatable, show the progress.
- Protect tenant borders with more than one guard, and test with foreign ids.

### Questions

Question: All endpoints, even the health check, become slow at the same time. What is your first idea?
Answer: Something blocks the event loop, such as a sync call or heavy calculation in an async endpoint. A full thread pool or processor would be the next idea. The asyncio debug mode or a profiler such as py-spy shows which function holds the loop.

Question: How do you make sure that one customer never sees the data of another?
Answer: The company comes from the token, and every query filters by it through shared functions. Row level security in the database is a second guard. Automatic tests call each endpoint with ids of a foreign company and expect 404.

Question: When would you split a FastAPI application into several services?
Answer: When a part needs different scaling, a different release rhythm or strict separation, and a team can own it. Until then, one application with clear packages is simpler: calls between parts cannot fail through the network, and one transaction can cover them.

Question: What would you do in the first minutes of an outage after a deployment?
Answer: Go back to the last working version, because that ends the damage fastest. Check that the database schema still fits the old code. Then look for the cause with logs and metrics, without the pressure.
