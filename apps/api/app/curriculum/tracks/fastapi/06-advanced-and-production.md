---
title: Advanced features and production
level: advanced
---

## Async database access
If your endpoints are `async def`, a normal database session blocks the event loop with every query. SQLAlchemy has a second set of classes whose methods you `await`. This lesson shows how to use them and the errors that everybody meets once.

### Setup

You need a driver that is async, for example `asyncpg` for PostgreSQL or `aiosqlite` for SQLite. The database address names it.

```python
from collections.abc import AsyncIterator
from typing import Annotated

from fastapi import Depends
from sqlalchemy.ext.asyncio import (
    AsyncSession, async_sessionmaker, create_async_engine,
)

engine = create_async_engine(
    "postgresql+asyncpg://shop@localhost/shop",
    pool_size=5,
    max_overflow=5,
    pool_pre_ping=True,
)
SessionLocal = async_sessionmaker(engine, expire_on_commit=False)


async def get_session() -> AsyncIterator[AsyncSession]:
    async with SessionLocal() as session:
        yield session


SessionDep = Annotated[AsyncSession, Depends(get_session)]
```

`pool_pre_ping` tests a connection before use, so a connection that the database has closed in the meantime does not cause an error.

### Endpoints

```python
@app.get("/books", response_model=list[BookOut])
async def list_books(session: SessionDep):
    query = select(Book).order_by(Book.title, Book.id).limit(50)
    return (await session.scalars(query)).all()


@app.post("/books", status_code=201, response_model=BookOut)
async def create_book(data: BookIn, session: SessionDep):
    book = Book(**data.model_dump())
    session.add(book)
    await session.commit()
    return book
```

What talks to the database is awaited: `get`, `scalars`, `execute`, `commit`, `rollback`, `refresh`, `flush`, `delete`. `add` only marks the object and has no `await`. Mind the brackets: first await the result, then call `.all()` on it.

### No lazy loading

In normal sessions, `book.author` loads the author when you touch it. In an async session that is not possible, because reading an attribute cannot `await`. You get `MissingGreenlet`, with a message about `greenlet_spawn`. It often comes from the response model, which reads a relation while it builds the JSON.

The repair is to load what you need in the query:

```python
query = select(Book).options(joinedload(Book.author), selectinload(Book.tags))
```

The same error appears after a commit if you left out `expire_on_commit=False`, since the values are then loaded again at the next use. And it appears for values that the database computes, such as an "updated at" column after a change. Call `await session.refresh(book)` before you read them.

There is a good side: the N+1 problem cannot hide. Code that would load lazily fails at once.

### One session, one task

A session is not made for use by two tasks at the same time. This is wrong:

```python
books, orders = await asyncio.gather(
    session.scalars(select(Book)), session.scalars(select(Order))
)
```

It ends with an error about concurrent operations, or worse, works most of the time. One connection does one query at a time anyway. If you really need parallel queries, open one session for each, and remember that one request then takes two connections from the pool.

### The pool is the real limit

An async app can hold thousands of requests, but only `pool_size + max_overflow` of them can use the database at once. With the settings above that is 10 per process. The others wait, and after 30 seconds they get a `TimeoutError` that mentions `QueuePool limit`. Common causes are:

- A session stays open while you wait for an outside service. Read first, end the session, call the service, and open a new one for writing.
- Slow queries hold connections. Find them and add an index.
- Sessions that are never closed, because somebody made them without `async with`.

Do the sum for the whole system. 10 connections, 4 workers and 3 machines make 120. PostgreSQL allows 100 by default. Use smaller pools, or a pooler such as PgBouncer between the app and the database.

### Transactions

`async with session.begin():` opens a transaction, commits at the end of the block and rolls back after an error. It makes the borders visible:

```python
async def move_stock(session: AsyncSession, source: int, target: int, amount: int):
    async with session.begin():
        rows = await session.scalars(
            select(Shelf)
            .where(Shelf.id.in_([source, target]))
            .order_by(Shelf.id)
            .with_for_update()
        )
        shelves = {shelf.id: shelf for shelf in rows}
        if shelves[source].stock < amount:
            raise NotEnoughStock(source)
        shelves[source].stock -= amount
        shelves[target].stock += amount
```

`with_for_update` locks both rows until the end, so a second move must wait. Locking in the order of the id prevents a **deadlock**, where two transactions each wait for the row of the other.

`begin()` raises an error if the session has already started a transaction, which happens with the first query. Use one style in a function: `begin()` around everything, or an explicit `commit`.

### Is async worth it here?

For an API that only talks to one database, sync code with `def` is simpler and often as fast, because the database is the limit and not the threads. Async pays off when a request also waits for other services, or when you hold many open connections. Do not mix: an `async def` endpoint with a sync session is the worst choice.

### Exercise

Under load, this endpoint causes pool timeouts, though the queries are fast. The payment service needs two seconds. What is wrong, and how do you change it?

```python
@app.post("/orders/{order_id}/pay")
async def pay(order_id: int, session: SessionDep):
    order = await session.get(Order, order_id)
    result = await payments.charge(order.total)
    order.status = result.status
    await session.commit()
```

### Solution

The first query takes a connection and starts a transaction. It stays open for the two seconds of the payment call. With 10 connections, only about 5 payments per second are possible, and everything else waits as well. Read the total, commit to give the connection back, call the service, and write the result in a second transaction:

```python
order = await session.get(Order, order_id)
total = order.total
await session.commit()
result = await payments.charge(total, key=f"order-{order_id}")
order.status = result.status
await session.commit()
```

The key makes the charge safe to repeat if the process dies between the steps.

### Key points

- An async engine needs an async driver, and every call that reaches the database is awaited.
- Lazy loading fails in async sessions, so load relations in the query.
- Use one session per task, and never share it in `asyncio.gather`.
- Do not hold a connection while you wait for other services.
- Connections add up over workers and machines.

### Questions

Question: What does the error MissingGreenlet tell you?
Answer: The code tried to reach the database at a place where it cannot await, usually by touching a relation or an expired attribute. Load the data in the query with selectinload or joinedload, and set expire_on_commit to False.

Question: Why can you not run two queries with asyncio.gather on one session?
Answer: A session uses one connection and one transaction, which can do only one operation at a time. Its internal state is not made for parallel use either. Use one session per task if you need it.

Question: Your pool size is 10, you run 4 workers on 3 machines, and the database refuses connections. Why?
Answer: Each worker process has its own pool, so up to 120 connections are possible, more than the database accepts. Use smaller pools, fewer workers or a shared pooler in front of the database.

## Streaming, server-sent events and WebSockets
A normal answer is complete before it is sent. That does not suit an export with a million rows, a progress bar or a chat. There are three tools: streams, events that the server sends, and WebSockets.

### Streaming a large answer

If you load a million rows into a list and return it, the memory is full and the client waits for a long time. Produce the data piece by piece with a generator.

```python
import csv
import io
from collections.abc import Iterator

from fastapi import FastAPI
from fastapi.responses import StreamingResponse
from fastapi.testclient import TestClient

app = FastAPI()


def csv_lines(rows) -> Iterator[str]:
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    for row in rows:
        writer.writerow(row)
        yield buffer.getvalue()
        buffer.seek(0)
        buffer.truncate()


@app.get("/export")
def export():
    rows = ((n, f"Book, part {n}") for n in range(1, 4))
    headers = {"Content-Disposition": 'attachment; filename="books.csv"'}
    return StreamingResponse(
        csv_lines(rows), media_type="text/csv", headers=headers
    )


print(TestClient(app).get("/export").text.replace("\r", ""))
```

Output:
```text
1,"Book, part 1"
2,"Book, part 2"
3,"Book, part 3"
```

At any moment only one line is in memory. The status and the headers are sent first. If row 500 000 fails, you can no longer change the 200 to a 500. The connection just breaks. So check everything that you can before the stream starts.

A normal generator runs in the thread pool, an async one on the event loop. For JSON, recent versions of FastAPI let the endpoint itself use `yield`. With the return type `AsyncIterable[Book]` the client gets one JSON object per line, a format called JSON Lines.

### Server-sent events

**Server-sent events** (SSE) are a simple text format on a normal HTTP response that stays open. The server sends events whenever it likes. In the browser, `new EventSource("/progress")` reads them and connects again by itself after a break.

```python
from fastapi import FastAPI
from fastapi.responses import StreamingResponse
from fastapi.testclient import TestClient

app = FastAPI()


async def progress():
    for step, percent in enumerate((50, 100), start=1):
        yield f'id: {step}\nevent: progress\ndata: {{"percent": {percent}}}\n\n'


@app.get("/progress")
async def watch():
    headers = {"Cache-Control": "no-cache", "X-Accel-Buffering": "no"}
    return StreamingResponse(
        progress(), media_type="text/event-stream", headers=headers
    )


print(TestClient(app).get("/progress").text)
```

Output:
```text
id: 1
event: progress
data: {"percent": 50}

id: 2
event: progress
data: {"percent": 100}
```

An empty line ends each event. After a break, the browser sends the last id in the header `Last-Event-ID`, so the server can continue from there. The header `X-Accel-Buffering` tells the proxy nginx not to collect the answer. Recent FastAPI versions have `EventSourceResponse` and `ServerSentEvent` in `fastapi.sse`, which write this format and the headers for you.

### WebSockets

A **WebSocket** is one connection on which both sides send messages at any time. It starts as an HTTP request and is then switched over.

```python
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.testclient import TestClient

app = FastAPI()
rooms: dict[str, set[WebSocket]] = {}


@app.websocket("/rooms/{name}")
async def room(socket: WebSocket, name: str):
    await socket.accept()
    members = rooms.setdefault(name, set())
    members.add(socket)
    try:
        while True:
            text = await socket.receive_text()
            for member in list(members):
                await member.send_json({"room": name, "text": text})
    except WebSocketDisconnect:
        pass
    finally:
        members.discard(socket)


client = TestClient(app)
with client.websocket_connect("/rooms/tea") as mina:
    with client.websocket_connect("/rooms/tea") as omar:
        omar.send_text("hello")
        print(mina.receive_json())
```

Output:
```text
{'room': 'tea', 'text': 'hello'}
```

The function runs as long as the connection lives. `receive_text` waits for the next message. When the client goes, it raises `WebSocketDisconnect`, and `finally` removes the socket from the room.

Things to know:

- Path, query, header and cookie parameters and `Depends` work as usual. There is no `HTTPException` after the accept. Close with `await socket.close(code=1008)`.
- Browsers cannot set the `Authorization` header for a WebSocket. Use a cookie, or a ticket: a random text that is valid for some seconds and one use.
- CORS does not apply. Check the `Origin` header yourself if you use cookies.
- The dict `rooms` lives in one process. With several workers, Mina and Omar may be in different ones. Then send messages through a shared channel, for example Redis pub/sub, and each worker passes them to its own sockets.
- A slow client can block the loop over the members. Give each connection a small queue of its own, and drop clients that fall too far behind.

### Which one?

| Need | Choice |
|---|---|
| a large download | streamed response |
| updates from server to client | server-sent events |
| both directions, many small messages | WebSocket |
| news once a minute | the client simply asks again |

SSE works over normal HTTP, so proxies, logs and logins stay as they are. Do not take a WebSocket only because the page should update.

All open connections end at a deployment. Clients must connect again, and not all in the same second: let them wait a random short time first.

### Exercise

A dashboard shows the number of open orders and must be current within two seconds. Clients never send anything. Which tool do you choose? What do you do so that 500 viewers do not cause 500 database queries every two seconds?

### Solution

Server-sent events, since data flows in one direction. One task per process, started in the lifespan, asks the database every two seconds and stores the number. The streams only read the stored number and send an event when it has changed. So the number of queries depends on the number of processes and not of viewers.

### Key points

- Stream large answers with a generator, and check for errors before the first piece.
- Server-sent events are the simple choice for updates from the server.
- WebSockets carry messages both ways and need their own login and Origin check.
- Connections in memory belong to one process, so several workers need a shared channel.

### Questions

Question: What happens if an error occurs in the middle of a streamed response?
Answer: The status 200 was already sent, so it cannot become 500. The connection is cut, and the client sees an incomplete answer. Do all checks before the stream starts, and let clients verify that the data is complete.

Question: When do you prefer server-sent events to WebSockets?
Answer: When only the server sends. SSE is plain HTTP, reconnects by itself, works with cookies and most proxies, and is easy to write. WebSockets are for messages in both directions.

Question: A chat works with one worker, but with four workers some messages are missing. Why?
Answer: The list of connections is in the memory of one process. Users in other processes never get the message. Publish each message to a shared channel such as Redis, and let every process forward it to its own connections.

## Calling other services
Most APIs call others: a payment service, a mail provider, another team's API. These calls are the most common reason for an outage, because you do not control the other side.

### One client for the process

`httpx` is an HTTP client with a sync and an async version. Create one client in the lifespan and share it. It keeps connections open and reuses them, which saves a TCP and TLS handshake for each call.

```python
from contextlib import asynccontextmanager

import httpx
from fastapi import FastAPI, Request


@asynccontextmanager
async def lifespan(app: FastAPI):
    async with httpx.AsyncClient(
        base_url="https://rates.example.com",
        timeout=httpx.Timeout(3.0, connect=1.0),
        limits=httpx.Limits(max_connections=20),
    ) as client:
        app.state.rates = client
        yield


def rates_client(request: Request) -> httpx.AsyncClient:
    return request.app.state.rates
```

The small dependency `rates_client` lets tests replace the client.

### Always set a timeout

Without a timeout, a service that hangs keeps your requests open, then your connections and memory, until your own API stops too. `httpx` has a limit of 5 seconds by default for each step, and `requests` has none at all. Choose a value that fits: if your endpoint should answer within one second, a call inside it cannot have ten.

`httpx` counts the time for connecting and for each wait for data, not for the whole call. To limit everything, wrap it in `asyncio.timeout(3)`.

### What can go wrong, and what you answer

| Problem | What you see | Your answer |
|---|---|---|
| no connection | `ConnectError` | 502 or 503 |
| too slow | `TimeoutException` | 504 |
| the other side fails | status 500 to 599 | 502 |
| your request was wrong | status 400 to 499 | 500, since your code is at fault |

```python
import asyncio

import httpx


class RateServiceDown(Exception):
    pass


async def fetch_rate(client: httpx.AsyncClient, code: str) -> float:
    for attempt in range(3):
        try:
            response = await client.get(f"/rates/{code}")
            if response.status_code < 500:
                response.raise_for_status()
                return response.json()["rate"]
            problem = f"status {response.status_code}"
        except httpx.TransportError as error:
            problem = type(error).__name__
        print("attempt", attempt + 1, "failed:", problem)
        await asyncio.sleep(0.01 * 2**attempt)
    raise RateServiceDown(problem)


answers = iter([httpx.Response(503), httpx.Response(200, json={"rate": 7.46})])


async def main():
    transport = httpx.MockTransport(lambda request: next(answers))
    base = "https://rates.example.com"
    async with httpx.AsyncClient(transport=transport, base_url=base) as client:
        print(await fetch_rate(client, "DKK"))


asyncio.run(main())
```

Output:
```text
attempt 1 failed: status 503
7.46
```

A connection problem or a status from 500 leads to another try. `raise_for_status` turns a 404 or another client error into an exception, which leaves the loop at once. Without it, you would read `rate` from an error page. An exception handler can turn `RateServiceDown` into a 502. `MockTransport` answers from a function, so the example and your tests need no network.

### Rules for a second try

- Repeat only what is **safe to repeat**. A GET is. A payment is not, unless the service accepts an idempotency key.
- Wait longer each time, and add a random part, so that a thousand clients do not come back in the same moment.
- Do not repeat after 400 or 404. The answer will be the same.
- Limit the total. Three services in a row with three tries each make 27 calls for one request.

If a service has failed many times, stop asking for a while and fail at once. This is a **circuit breaker**. It protects your users from long waits and gives the other side time to recover.

### Several calls at once

Two calls that do not need each other should run together.

```python
import asyncio


async def call(name: str, answer: int) -> int:
    print("start", name)
    await asyncio.sleep(0.01)
    return answer


async def optional(work, default):
    try:
        async with asyncio.timeout(0.05):
            return await work
    except (TimeoutError, ConnectionError):
        return default


async def main():
    async with asyncio.TaskGroup() as group:
        price = group.create_task(call("price", 12))
        stock = group.create_task(optional(call("stock", 3), default=None))
    print(price.result(), stock.result())


asyncio.run(main())
```

Output:
```text
start price
start stock
12 3
```

The endpoint now takes as long as the slowest call, not the sum. A `TaskGroup` cancels the others when one fails. `optional` shows another decision: the page can be shown without the stock, so a failure there gives a default. Decide for each service whether your answer makes sense without it.

For many calls, for example 500 addresses, limit how many run at once with `asyncio.Semaphore(10)`. Otherwise you attack the other side.

### Cache what changes slowly

Exchange rates that change daily need not be loaded per request. Keep them for some minutes, in memory per process, or in Redis for all. If the service is down, a slightly old value is often better than none.

### Exercise

`GET /products/7` calls three services one after the other, each with about 200 ms: price (needed), reviews (nice to have), delivery date (nice to have). Sometimes the reviews hang for 30 seconds. Improve it.

### Solution

Run the three calls together in a `TaskGroup`, so the usual time falls from 600 ms to about 200 ms. Give each a timeout, for example 500 ms. Wrap reviews and delivery date in `optional`, so a problem there gives `null` in the answer, which the documentation mentions. If the price fails, answer 502 or 504. Cache the reviews for some minutes, since nobody minds if they are a little old.

### Key points

- Share one client per process, made in the lifespan.
- Every outside call needs a timeout, and a plan for what happens when it fails.
- Repeat only safe calls, with growing and random waiting times and a limit.
- Run independent calls together, and let optional ones fail softly.

### Questions

Question: Why is a new AsyncClient for every request a bad idea?
Answer: Each one opens new connections, so every call pays for the TCP and TLS handshake, and under load you run out of ports. A shared client keeps connections open in a pool. Create it in the lifespan and close it at shutdown.

Question: A partner service hangs, and soon your whole API is down. How does that happen, and what prevents it?
Answer: Requests that wait for the partner pile up and hold threads, connections and memory until nothing is left for others. A short timeout, a limit on parallel calls and a circuit breaker keep the damage small.

Question: Which failed calls may you repeat automatically?
Answer: Idempotent ones, such as GET, after connection errors, timeouts and 502, 503 or 504. A POST only with an idempotency key. Never repeat after a 400, since the same request fails again.

Question: Your service gets 401 from an internal service. What should your client see?
Answer: Not 401, because your client did nothing wrong and would try to sign in again. It is an error in your own configuration, so answer 500 or 502 and write the details to the log.

## Deployment
`fastapi dev` on your laptop is not a service. In production the app must start again after a crash, use all processor cores, speak HTTPS and be replaced without a gap. This lesson goes through the pieces.

### Processes

One worker process uses one processor core for Python code. For more, run several:

```bash
fastapi run app/main.py --port 8000 --workers 4
uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 4
```

Both lines do nearly the same. `fastapi run` starts Uvicorn without the reloader and listens on all addresses. The main process starts four workers and replaces one that dies.

How many workers? For async code, start with one per core and measure. Each has its own memory, its own connection pool and its own lifespan. A cache in a dict exists four times with different contents.

On Kubernetes and similar platforms, run **one** process per container and let the platform start more containers. It can then watch, stop and count each one.

### A container

```dockerfile
FROM python:3.13-slim

ENV PYTHONUNBUFFERED=1
WORKDIR /code
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app ./app
RUN useradd --create-home shop
USER shop
CMD ["fastapi", "run", "app/main.py", "--port", "8000", "--proxy-headers"]
```

- The requirements are copied before the code. As long as they do not change, Docker reuses that slow layer.
- `PYTHONUNBUFFERED` sends log lines at once.
- The app runs as an ordinary user, not as root.
- The `CMD` is a list. In the other form, a shell stands between and may not pass on the stop signal, so the app is killed instead of stopped cleanly.

Pin exact versions in `requirements.txt` or use a lock file. FastAPI, Starlette and Pydantic change together, and a build next month should give the same result.

### Behind a proxy

A **reverse proxy** or load balancer stands in front of the app: nginx, Traefik or a service of your cloud. It ends HTTPS, limits the body size, holds slow clients and spreads the requests.

The app then sees only the address of the proxy and plain `http`. The proxy sends the real values in the headers `X-Forwarded-For` and `X-Forwarded-Proto`. With `--proxy-headers`, Uvicorn uses them, but only from addresses that you trust with `--forwarded-allow-ips`. If you trust everybody, a client can invent its own address and pass your rate limit.

If the proxy serves the app under `/api` and removes this part, tell the app with `--root-path /api`. Otherwise the docs page looks for `/openapi.json` at the wrong place.

### Health checks

Offer two addresses:

- **Liveness**, `/health/live`: returns 200 without looking at anything else. If it fails, the platform restarts the process.
- **Readiness**, `/health/ready`: checks what the app needs, for example `SELECT 1`. If it fails, the platform sends no requests here, but it does not restart.

Do not check the database in the liveness probe. If the database has a short problem, all copies restart at once and make things worse.

### Stopping cleanly

At a deployment the platform sends the signal SIGTERM. Uvicorn stops accepting connections, finishes the running requests, runs the end of the lifespan and leaves. Give it enough time (Uvicorn's option `--timeout-graceful-shutdown 25`), less than the platform waits before it kills. Long streams must notice the end, or they hold it up.

Run database migrations as an own step before the new version starts. Old and new code run side by side for a while, so the schema must fit both.

### Seeing what happens

- **Logs.** Write JSON lines to the standard output, with time, level, request id, path, status and duration. No passwords, tokens or full bodies.
- **Metrics.** Count requests by path and status, and measure times. Watch the slowest 1 or 5 percent, not only the average. Use the path pattern `/books/{book_id}` as the label, not the real path, or each book makes a new series.
- **Traces.** OpenTelemetry follows one request through all services and shows where the time went. Recent versions of FastAPI have support for it built in.
- **Error reports.** Send exceptions with their traceback to a tool that groups them.

### A list before going live

1. Settings come from the environment, and no secret is in Git or in the image.
2. HTTPS only, real CORS origins, and trusted hosts.
3. Docs are off or protected, if the API is not public.
4. Timeouts on every outside call and on the database.
5. Limits: body size, page size, login attempts.
6. Backups that somebody has restored once.
7. A way back: the last version can be deployed again within minutes.

### Exercise

After the move behind a load balancer, three things look strange: all log lines show the same client address, redirects lead to `http://`, and the first requests after each deployment fail with 502. Explain each.

### Solution

1. The app sees the balancer as the client. Turn on proxy headers and trust the balancer's address. 2. The same setting: without `X-Forwarded-Proto` the app believes that the scheme is http. 3. The balancer sends requests before the new process is ready, or the old process ends before it is taken out. Add a readiness check, and let old processes finish their requests before they leave.

### Key points

- One process uses one core. Use several workers, or several containers with one process each.
- Trust forwarded headers only from your own proxy.
- Liveness checks the process alone, and readiness checks what it needs.
- Migrations run once, before the new code, and fit both versions.

### Questions

Question: Why run one worker per container on Kubernetes?
Answer: The platform already starts, watches, restarts and counts containers. With one process each, memory limits, health checks and scaling fit the unit that really runs. A process manager inside hides failures from the platform.

Question: What is the difference between a liveness and a readiness probe?
Answer: Liveness asks whether the process still works, and a failure restarts it. Readiness asks whether it can serve requests now, and a failure only takes it out of the traffic. Checking the database in liveness can restart all copies during a short database problem.

Question: What does a multi worker setup change for data in memory?
Answer: Each worker has its own copy. Caches differ, counters are wrong and WebSocket users in other processes are not reached. Shared state belongs in Redis or the database.

Question: Why must the app be told which proxy to trust?
Answer: Forwarded headers are ordinary text that any client can send. If the app believes them from everybody, a client can fake its address and avoid rate limits or address checks.

## Performance
"FastAPI is fast" says little about your endpoint. The framework needs a small part of a millisecond, and your queries need the rest. Performance work means finding where the time goes, and changing that.

### Measure first

1. Look at real numbers: which paths have many calls multiplied by a long time? Use the 95th percentile, the time that 95 percent of the requests stay below.
2. Repeat the problem with a load tool such as `k6`, `wrk` or `locust`, with realistic data. A table with ten rows proves nothing.
3. Split one slow request into parts: database, outside calls, own code, JSON.
4. Change one thing and measure again.

A small middleware gives a first idea:

```python
@app.middleware("http")
async def measure(request: Request, call_next):
    start = time.perf_counter()
    response = await call_next(request)
    millis = (time.perf_counter() - start) * 1000
    response.headers["Server-Timing"] = f"app;dur={millis:.1f}"
    return response
```

Browsers show the header `Server-Timing` in their network view. For your own code, a sampling profiler such as `py-spy` can look into a running process without a restart.

### The usual suspects, in order

| Cause | Sign | Repair |
|---|---|---|
| too many queries | the number grows with the list | `selectinload`, `joinedload` |
| a missing index | one query is slow, more so with growth | `EXPLAIN`, then an index |
| a blocking call in `async def` | all requests become slow together | async library or thread |
| calls in a row | time is the sum of the parts | run them together |
| huge answers | slow only for large lists | paging, fewer fields |
| pool too small or held too long | waiting without a slow query | shorter sessions |
| heavy calculation | the processor is at 100 percent | cache, other process |

### Loading less

A list view with title and price does not need whole objects with long descriptions. Select columns:

```python
rows = session.execute(select(Book.id, Book.title, Book.price).limit(50))
return [BookLine(id=r.id, title=r.title, price=r.price) for r in rows]
```

### The cost of JSON and validation

With a return model, FastAPI reads your objects into the model, checks them and writes JSON. Pydantic does this in compiled code, so for normal answers the cost is small. For thousands of rows it shows. Then ask first why anybody needs thousands of rows at once.

If you already have correct data, for example JSON text from a cache, return it directly and skip all of it:

```python
import json

from fastapi import FastAPI, Response
from fastapi.testclient import TestClient

app = FastAPI()
cache: dict[str, bytes] = {}
builds = 0


def build_catalog() -> bytes:
    global builds
    builds += 1
    return json.dumps([{"id": n, "title": f"Book {n}"} for n in range(3)]).encode()


@app.get("/catalog")
def catalog():
    if "catalog" not in cache:
        cache["catalog"] = build_catalog()
    return Response(cache["catalog"], media_type="application/json")


client = TestClient(app)
print(client.get("/catalog").json() == client.get("/catalog").json(), builds)
```

Output:
```text
True 1
```

### Caching

Three places can keep an answer:

- **The client or a proxy**, told by `Cache-Control: public, max-age=60`. The request never reaches you.
- **A shared cache** such as Redis. All workers see the same content.
- **The process**, in a dict or with `lru_cache`. This is the fastest, but each worker has its own, and it must be limited in size.

A cache needs an answer to two questions. How old may the value be? And who must not see it? A key without the user's id shows private data to others. That is one of the worst bugs a cache can cause.

When a popular entry ends, a hundred requests may build it at the same moment. Let one build it under a lock, while the others wait or get the old value.

### More requests, not faster ones

If each request is as fast as it can be, add workers or machines. The app must be **stateless** for this: no sessions or files in the process. Then the database becomes the limit. Read-only copies, caching and fewer queries help there. Ten more app servers do not. They only open more connections.

To protect the service, refuse early. A limit on parallel work with a quick 503 is better than a queue in which everybody waits for a minute.

### Startup and size

Heavy imports, such as a machine learning library, make each worker slow to start and large in memory. Load large models once in the lifespan, not per request. If only one endpoint needs them, move it to a service of its own.

### Exercise

`GET /orders` needs 40 ms with 20 orders in the test and 2.5 seconds in production with 100 orders per page. The log shows 201 queries. The database runs on another machine, with 10 ms for each round trip. Explain the number, and estimate the time after the repair.

### Solution

One query for the list, and two more for each order, for example the customer and the lines: 1 + 100 + 100 = 201. At 10 ms each, that is about 2 seconds, plus some work in Python. With `joinedload` for the customer and `selectinload` for the lines, 2 queries remain. The time falls to about 20 ms for the round trips plus the queries themselves, perhaps 50 ms in total. The test missed it because its database is on the same machine and has few rows. A test that counts queries would find it.

### Key points

- Measure where the time goes before you change anything.
- Most slow endpoints have too many queries, a missing index or a blocking call.
- Every cache needs a limit for age and size, and a key that includes who may see the data.
- More app servers help only while the database is not the limit.

### Questions

Question: An endpoint became slow. How do you proceed?
Answer: Look at metrics to see since when and for whom, then break one request into database, outside calls and own code. Usually it is the number or speed of queries. Repair the largest part, measure again, and add a test or alarm that catches a return.

Question: Is the response model a performance problem?
Answer: Rarely. Validation and JSON writing run in compiled code and cost little next to a query. For very large answers they count, and then paging or sending prepared JSON helps more than removing the model, which also protects private fields.

Question: You double the number of workers and nothing improves. What does that tell you?
Answer: The workers were not the limit. Probably all wait for the same database, lock or outside service. More workers may even make it worse through more connections. Find what the requests wait for.
