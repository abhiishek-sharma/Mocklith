---
title: Building blocks of an application
level: intermediate
---

## Dependencies
Twenty endpoints need the current user. Ten need paging, and nearly all need a database session. Copying these lines is slow and dangerous: one day somebody forgets the login check. A **dependency** is a function that prepares something, and FastAPI calls it for every endpoint that asks for it. This style, where a function says what it needs and somebody else provides it, is called **dependency injection**.

### Asking for a dependency

```python
from typing import Annotated

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.testclient import TestClient

app = FastAPI()
KEYS = {"key-mina": "mina", "key-omar": "omar"}


def current_user(x_api_key: Annotated[str | None, Header()] = None) -> str:
    if x_api_key not in KEYS:
        raise HTTPException(status_code=401, detail="Unknown key")
    return KEYS[x_api_key]


User = Annotated[str, Depends(current_user)]


@app.get("/me")
def me(user: User):
    return {"name": user}


client = TestClient(app)
print(client.get("/me").status_code)
print(client.get("/me", headers={"X-API-Key": "key-omar"}).json())
```

Output:
```text
401
{'name': 'omar'}
```

Read it step by step.

1. A request for `/me` arrives. FastAPI sees that `user` depends on `current_user`.
2. `current_user` has parameters of its own. FastAPI fills them by the same rules as for an endpoint, here from a header.
3. It calls `current_user`. If that raises, the endpoint never runs.
4. The returned value is passed as `user`.

Note that you write `Depends(current_user)` without calling the function. FastAPI does the call. The name `User` stands for the whole pair of type and dependency, so the endpoints stay short.

The parameters of a dependency also appear in the docs page.

### Dependencies of dependencies

A dependency may ask for others, and so on. FastAPI works out the order.

```python
from typing import Annotated

from fastapi import Depends, FastAPI, HTTPException
from fastapi.testclient import TestClient

app = FastAPI()


def load_settings():
    print("load settings")
    return {"admins": {"mina"}}


Settings = Annotated[dict, Depends(load_settings)]


def current_user(name: str, settings: Settings) -> str:
    return name


def admin(user: Annotated[str, Depends(current_user)], settings: Settings) -> str:
    if user not in settings["admins"]:
        raise HTTPException(status_code=403, detail="Admins only")
    return user


@app.delete("/books/{book_id}")
def delete_book(book_id: int, user: Annotated[str, Depends(admin)]):
    return f"{user} removed {book_id}"


client = TestClient(app)
print(client.delete("/books/4?name=mina").json())
print(client.delete("/books/4?name=omar").json())
```

Output:
```text
load settings
mina removed 4
load settings
{'detail': 'Admins only'}
```

Two parts ask for the settings, but `load settings` appears once per request. Within one request the result of a dependency is kept and reused. This matters for a database session: the login check and the endpoint get the same one. `Depends(f, use_cache=False)` turns the reuse off. Between requests nothing is kept.

### When you do not need the value

If a check only has to pass, list it in the decorator. For a group of endpoints, list it on the router, and for all of them on the app.

```python
@app.delete("/books/{book_id}", dependencies=[Depends(admin)])
def delete_book(book_id: int): ...


app = FastAPI(dependencies=[Depends(check_api_key)])
```

### Classes and dependencies with settings

`Depends` accepts anything that can be called. With a class, FastAPI creates an object, and the parameters of `__init__` are filled from the request. That is useful to group query parameters, though a Pydantic model with `Query()` now does this better.

An object with a `__call__` method gives a dependency that you can configure:

```python
from typing import Annotated

from fastapi import Depends, FastAPI, HTTPException
from fastapi.testclient import TestClient


class RequireRole:
    def __init__(self, role: str):
        self.role = role

    def __call__(self, role: str = "guest") -> str:
        if role != self.role:
            raise HTTPException(status_code=403, detail=f"Needs {self.role}")
        return role


app = FastAPI()


@app.get("/stock")
def stock(role: Annotated[str, Depends(RequireRole("clerk"))]):
    return f"hello {role}"


client = TestClient(app)
print(client.get("/stock").json(), client.get("/stock?role=clerk").json())
```

Output:
```text
{'detail': 'Needs clerk'} hello clerk
```

`RequireRole("clerk")` runs once, when the file is loaded. The call runs for each request.

### What dependencies give you

- **One place** for a rule such as the login check.
- **A visible signature**: you read what an endpoint needs and who may call it.
- **Easy tests**: a test replaces a dependency with a fake one through `app.dependency_overrides`. The chapter on tests shows it.

Do not make a dependency out of everything. A calculation that needs nothing from the request is a normal function that you call.

### Exercise

Write a dependency `paging` with the query parameters `page` (from 1, default 1) and `size` (1 to 100, default 10). It returns a tuple `(offset, limit)`. Use it in `GET /books`, which returns the numbers 0 to 24 of the wished page.

### Solution

```python
from typing import Annotated

from fastapi import Depends, FastAPI, Query
from fastapi.testclient import TestClient

app = FastAPI()


def paging(
    page: Annotated[int, Query(ge=1)] = 1,
    size: Annotated[int, Query(ge=1, le=100)] = 10,
) -> tuple[int, int]:
    return (page - 1) * size, size


Paging = Annotated[tuple[int, int], Depends(paging)]


@app.get("/books")
def books(paging: Paging):
    offset, limit = paging
    return list(range(25))[offset : offset + limit]


print(TestClient(app).get("/books?page=3").json())
```

Output:
```text
[20, 21, 22, 23, 24]
```

Every list in the API can now use `Paging`, and the upper limit of 100 is set in one place.

### Key points

- `Depends(f)` lets FastAPI call `f`, fill its parameters from the request and pass the result.
- If a dependency raises, the endpoint does not run.
- Within one request, each dependency runs once and its result is shared.
- `dependencies=[...]` on an endpoint, router or app runs checks whose value you do not need.

### Questions

Question: Why put the login check in a dependency instead of in each endpoint?
Answer: The rule is written once, and it runs before the endpoint. The signature shows which endpoints need a user, and tests can replace the check. With copied code, sooner or later one endpoint lacks it.

Question: Two dependencies of one endpoint both depend on get_db. How many sessions are opened?
Answer: One. FastAPI keeps the result of a dependency for the length of the request, so all parts share the session. With use_cache=False each use would call it again.

Question: How do you make a dependency that takes a setting, such as the needed role?
Answer: Use an object whose class has `__call__`, or a function that returns a function. `Depends(RequireRole("clerk"))` creates the object once with its setting, and FastAPI calls it for each request.

## Dependencies with yield
Some things must be given back: a database session, a file, a lock. If the endpoint fails halfway, the cleanup must still happen. In plain Python you would use `with`. In FastAPI you write a dependency that uses `yield` instead of `return`.

### Before and after

```python
from typing import Annotated

from fastapi import Depends, FastAPI, HTTPException
from fastapi.testclient import TestClient

app = FastAPI()


def get_session():
    print("open")
    try:
        yield "session"
    finally:
        print("close")


Session = Annotated[str, Depends(get_session)]


@app.get("/books/{book_id}")
def read_book(book_id: int, session: Session):
    print("query with", session)
    if book_id > 100:
        raise HTTPException(status_code=404)
    return book_id


client = TestClient(app)
print(client.get("/books/1").status_code)
print(client.get("/books/999").status_code)
```

Output:
```text
open
query with session
close
200
open
query with session
close
404
```

The code before `yield` runs before the endpoint. The yielded value is what the endpoint gets. The code after `yield` runs at the end. Because of `try` and `finally`, `close` is printed after an error too. Without them, an exception would jump out of the `yield` line and the session would stay open.

If several dependencies with `yield` depend on each other, they close in the opposite order. What was opened last is closed first, so a repository can still use the session while it cleans up.

### Catching the error

An exception from the endpoint arrives at the `yield` line. You can react, for example undo a transaction.

```python
def get_session():
    session = SessionLocal()
    try:
        yield session
        session.commit()
    except Exception:
        session.rollback()
        raise
    finally:
        session.close()
```

The bare `raise` is important. If you catch an exception and do not raise again, FastAPI does not know what happened, and the client gets a 500 without a trace of the reason.

### When exactly does the end part run?

This detail is asked in interviews, and it has changed between versions of FastAPI. In current versions, the part after `yield` runs **after the response was sent**. This allows a streamed response to read from the session while it is being sent.

It has a price. In the example above, `commit` happens after the client already has its 200. If the commit fails, the client was told a lie. So commit inside the endpoint or the service, before you return, and use the dependency only to open, roll back and close.

You can also choose the moment with `scope`:

| Scope | Cleanup happens |
|---|---|
| `Depends(f)`, the same as `scope="request"` | after the response was sent |
| `Depends(f, scope="function")` | after the endpoint returns, before the response is sent |

```python
from typing import Annotated

from fastapi import Depends, FastAPI, Request
from fastapi.testclient import TestClient

app = FastAPI()


def resource(name):
    def provide():
        yield name
        print("cleanup", name)

    return provide


@app.middleware("http")
async def watch(request: Request, call_next):
    response = await call_next(request)
    print("response starts")
    return response


@app.get("/")
def home(
    late: Annotated[str, Depends(resource("late"))],
    early: Annotated[str, Depends(resource("early"), scope="function")],
):
    return "ok"


TestClient(app).get("/")
```

Output:
```text
cleanup early
response starts
cleanup late
```

With `scope="function"` an error in the end part can still change the answer, and the resource is free earlier. That helps when a slow client takes a long time to read the response and your database connections are few.

### One object for the whole life of the app

A pool of connections, an HTTP client or a large file in memory should be made once, not per request. The classic place is the **lifespan** function. The code before `yield` runs at the start, and the code after it at the end.

```python
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.testclient import TestClient


@asynccontextmanager
async def lifespan(app: FastAPI):
    print("load rates")
    app.state.rates = {"EUR": 1.0, "DKK": 7.46}
    yield
    print("shut down")


app = FastAPI(lifespan=lifespan)


@app.get("/rates/{code}")
def rate(code: str, request: Request):
    return request.app.state.rates[code]


with TestClient(app) as client:
    print(client.get("/rates/DKK").json(), client.get("/rates/EUR").json())
```

Output:
```text
load rates
7.46 1.0
shut down
```

The test client runs the lifespan only when you use it with `with`. Forgetting this is a frequent reason for `AttributeError: 'State' object has no attribute ...` in tests.

Recent versions also accept a dependency with `yield` and `scope="lifespan"`. It opens once per process, and endpoints ask for it like any other dependency. Older code uses `@app.on_event("startup")`, which was replaced by the lifespan.

> Every worker process runs its own lifespan. Four workers mean four pools and four copies of the data in memory, and they do not share changes.

### Exercise

Write a dependency `timer` with `yield` that gives the endpoint an empty list. The endpoint adds the names of the steps it did. After the request, the dependency prints `steps: 2` and the names. It must print even if the endpoint raises.

### Solution

```python
from typing import Annotated

from fastapi import Depends, FastAPI, HTTPException
from fastapi.testclient import TestClient

app = FastAPI()


def step_log():
    steps: list[str] = []
    try:
        yield steps
    finally:
        print("steps:", len(steps), steps)


@app.get("/checkout")
def checkout(steps: Annotated[list[str], Depends(step_log)]):
    steps.append("check stock")
    steps.append("charge card")
    raise HTTPException(status_code=502, detail="Payment service is down")


print(TestClient(app).get("/checkout").status_code)
```

Output:
```text
steps: 2 ['check stock', 'charge card']
502
```

The endpoint and the dependency share one list object. The endpoint changes it, and the dependency reads it afterwards.

### Key points

- Code before `yield` prepares, and code after it cleans up. Use `try` and `finally`.
- If you catch an exception around `yield`, raise it again.
- In current versions, cleanup runs after the response was sent, so commit before you return.
- `lifespan` creates things once per process, and the test client runs it only inside `with`.

### Questions

Question: Why is it risky to commit the transaction after yield in the session dependency?
Answer: In current versions that code runs after the response was sent. If the commit fails, the client already has a success answer although nothing was saved. Commit in the endpoint or service before returning.

Question: What does the finally block add in a dependency with yield?
Answer: When the endpoint raises, the exception comes out of the yield line. Without finally the lines after it are skipped and the resource stays open. With finally the cleanup runs in both cases.

Question: Where do you create an HTTP client that all requests share?
Answer: In the lifespan, before its yield, and close it after the yield. Making one per request loses the reuse of connections, and making it at import time can fail in tests or tie it to the wrong event loop.

Question: A test fails because app.state.rates does not exist, but the app works when you run it. Why?
Answer: The test client was used without a with block, so the lifespan did not run. Write `with TestClient(app) as client:`.

## Routers, project layout and settings
One `main.py` is fine for five endpoints. With fifty, nobody finds anything, and two people cannot work on it without conflicts. FastAPI offers routers to split the endpoints, and Python packages do the rest.

### Routers

An `APIRouter` collects endpoints like a small app. The main app includes it.

```python
from fastapi import APIRouter, FastAPI
from fastapi.testclient import TestClient

books = APIRouter(prefix="/books", tags=["books"])


@books.get("")
def list_books():
    return ["Tides"]


@books.get("/{book_id}")
def read_book(book_id: int):
    return {"id": book_id}


app = FastAPI()
app.include_router(books, prefix="/v1")

client = TestClient(app)
print(client.get("/v1/books").json(), client.get("/v1/books/3").json())
print(app.url_path_for("read_book", book_id=3))
```

Output:
```text
['Tides'] {'id': 3}
/v1/books/3
```

The prefix is put before each path. `tags` groups the endpoints on the docs page. A router can also have `dependencies=[Depends(admin)]`, which protects everything in it, and `responses={404: {"model": ErrorOut}}` to describe common errors.

Write the list path as `""` and not as `"/"`, so that its address is `/books`. With `"/"` it is `/books/`, and a call to `/books` gets a redirect first. That costs an extra trip, and behind a proxy with a wrong setup it can lead to `http` instead of `https`.

### A layout that grows

```text
bookshop/
  pyproject.toml
  app/
    main.py            creates the app, includes routers
    settings.py        reads the configuration
    db.py              engine and session
    deps.py            shared dependencies: session, current user
    books/
      router.py        endpoints: HTTP in, HTTP out
      schemas.py       Pydantic models
      models.py        database tables
      service.py       business rules
    orders/
      ...
  tests/
```

The code is grouped by subject. Everything about books lies together, which is easier to follow than one folder for all routers and another for all models. In a small project, flat files are enough.

Keep the layers apart:

- The **router** knows HTTP: status codes, parameters, response models.
- The **service** knows the business: may this book be lent? It raises its own exceptions.
- The **models** know the tables.

Is a service layer always needed? No. If an endpoint only loads a row and returns it, an extra function adds nothing. Add one when a rule is used twice or when an endpoint grows past one screen.

If two modules import each other, Python fails with a circular import. Usually `main.py` imports the routers, routers import `deps.py`, and nothing imports `main.py`.

### Settings

The same code runs on your desk, in tests and in production. What differs, such as the database address, must not stand in the code. Read it from **environment variables**. The package `pydantic-settings`, which comes with `fastapi[standard]`, does it with a model.

```python
from functools import lru_cache
from typing import Annotated

from fastapi import Depends
from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="SHOP_", env_file=".env")

    database_url: str
    token_secret: SecretStr
    page_limit: Annotated[int, Field(ge=1, le=500)] = 100
    debug: bool = False


@lru_cache
def get_settings() -> Settings:
    return Settings()


SettingsDep = Annotated[Settings, Depends(get_settings)]
```

- `SHOP_DATABASE_URL` fills `database_url`. Names are not case sensitive.
- A field without a default is required. If it is missing, the program stops when the settings are first read, with a clear message. That is much better than a strange error at the first request. Read them once at startup.
- `.env` is a text file with lines such as `SHOP_DEBUG=true`, for your own machine. Real environment variables win over it. Keep it out of Git.
- `SecretStr` prints as stars. Call `get_secret_value()` where you need the text.
- `lru_cache` keeps the first result, so the file is read once.

As a dependency, the settings can be replaced in a test: `app.dependency_overrides[get_settings] = lambda: Settings(...)`.

### Making the docs useful

The docs page is what other teams see first. Small additions help:

```python
app = FastAPI(title="Bookshop API", version="1.4.0", docs_url="/docs")


@app.get(
    "/books/{book_id}",
    summary="Read one book",
    responses={404: {"description": "No book has this id"}},
)
def read_book(book_id: int) -> BookOut:
    """Returns the public data of a book, also when it is sold out."""
```

The text in quotes under the function, its docstring, becomes the description. `include_in_schema=False` hides an internal endpoint, but hiding is not protection: the address still works. Some teams switch the docs off in production with `docs_url=None, redoc_url=None, openapi_url=None`.

Programs can create client code from `/openapi.json`. The names of the generated functions come from the operation id. By default it contains the function name, the path and the method, so a change of the path changes the client. Set `operation_id="read_book"` when you depend on it.

### Exercise

You have the routers `books` and `admin`. All admin endpoints need the dependency `require_admin`, and both should live under `/api`. Write the lines in `main.py`. Which single mistake would leave the admin endpoints open?

### Solution

```python
app = FastAPI()
app.include_router(books.router, prefix="/api")
app.include_router(
    admin.router, prefix="/api/admin", dependencies=[Depends(require_admin)]
)
```

The danger is to include the admin router somewhere without the dependency, for example in a second place for a test or a new version. It is safer to write the dependency into `APIRouter(dependencies=[...])` itself, so the router is never without it. A test that calls every admin path without a login and expects 401 guards it further.

### Key points

- Routers split endpoints, and `include_router` adds a prefix, tags and dependencies.
- Group code by subject, and keep HTTP, business rules and tables apart.
- Settings come from the environment, through a `BaseSettings` model that checks them at startup.
- Hiding an endpoint from the docs does not protect it.

### Questions

Question: What can you set for a whole router?
Answer: A path prefix, tags for the docs, shared dependencies such as a login check, and descriptions of common error responses. You can set them in APIRouter itself or when you include it, and both are combined.

Question: Why read configuration into a Pydantic settings model instead of calling os.getenv where you need it?
Answer: All settings stand in one place with their types and defaults. Missing or wrong values stop the program at the start with a clear message. A test can replace the whole object through a dependency override.

Question: Why is get_settings wrapped in lru_cache?
Answer: So that the environment and the .env file are read and checked once, and every request gets the same object. As it stays a function, it can still be used with Depends and replaced in tests.

Question: Your colleague hides the admin endpoints with include_in_schema=False and says that they are safe. What do you answer?
Answer: The setting only removes them from the description. Anyone who guesses or knows the path can call them. They need authentication and a check of the role.

## Middleware, CORS and what ASGI is
Some work concerns every request: measure the time, add a header, write a log line. A dependency can do part of it, but it does not see requests that match no endpoint, and it does not see the final response. A **middleware** wraps the whole application.

### A simple middleware

```python
from fastapi import FastAPI, Request
from fastapi.testclient import TestClient

app = FastAPI()


@app.middleware("http")
async def add_request_id(request: Request, call_next):
    request_id = request.headers.get("X-Request-ID", "new-id")
    request.state.request_id = request_id
    response = await call_next(request)
    response.headers["X-Request-ID"] = request_id
    print(request.method, request.url.path, response.status_code)
    return response


@app.get("/books")
def books(request: Request):
    return {"seen": request.state.request_id}


client = TestClient(app)
answer = client.get("/books", headers={"X-Request-ID": "r-17"})
print(answer.json(), answer.headers["X-Request-ID"])
client.get("/nowhere")
```

Output:
```text
GET /books 200
{'seen': 'r-17'} r-17
GET /nowhere 404
```

`call_next` passes the request on to the next layer and gives you the response. `request.state` carries values to the endpoint. The unknown path was logged too.

A **request id** is one of the most useful things in production. Put it in every log line, and you can follow one call through several services.

### The order of layers

Middleware works like the skins of an onion. The one that is added **last** is the outermost: it sees the request first and the response last.

```python
app.add_middleware(GZipMiddleware, minimum_size=1000)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["shop.example.com"])
```

Here the host check runs first, so a bad request is refused before other work starts.

| Ready made | What it does |
|---|---|
| `CORSMiddleware` | allows web pages from other origins to call you |
| `GZipMiddleware` | compresses larger responses |
| `TrustedHostMiddleware` | refuses requests with an unknown Host header |
| `HTTPSRedirectMiddleware` | sends HTTP callers to HTTPS |

### CORS

Your page at `https://shop.example.com` calls the API at `https://api.example.com`. The browser sees two different **origins** (scheme, host and port together) and does not let the page read the answer, unless the API allows it. This protection lives in the browser. Other programs, such as curl or your test client, do not care.

```python
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.testclient import TestClient

app = FastAPI()
app.add_middleware(
    CORSMiddleware,
    allow_origins=["https://shop.example.com"],
    allow_methods=["GET", "POST"],
    allow_headers=["Authorization", "Content-Type"],
    allow_credentials=True,
)


@app.get("/books")
def books():
    return []


client = TestClient(app)
for origin in ("https://shop.example.com", "https://evil.example.net"):
    answer = client.get("/books", headers={"Origin": origin})
    print(answer.status_code, answer.headers.get("access-control-allow-origin"))
```

Output:
```text
200 https://shop.example.com
200 None
```

Both requests ran, and both got 200. Only the header differs. The browser reads it and hides the second answer from the page. So CORS is not a protection of your server. It loosens a protection of the browser.

For requests with JSON, `Authorization` or methods such as DELETE, the browser first asks with an OPTIONS request, the **preflight**. The middleware answers it.

List real origins. `allow_origins=["*"]` means every site, and the CORS standard does not allow it together with cookies. The middleware then reflects the caller's origin when a cookie is sent, which opens your API to every page. Never combine a star with credentials.

> If your endpoint crashes, the browser may complain about CORS although the setting is right. The answer to an unexpected error is made outside the CORS layer and lacks the header. Look at the server log first.

### What ASGI is

An **ASGI application** is an async callable with three arguments. `scope` is a dict with the facts about the request, `receive` gives the body in pieces, and `send` sends the response. FastAPI is one, and so is each middleware.

```python
import asyncio


async def tiny_app(scope, receive, send):
    print(scope["type"], scope["method"], scope["path"])
    headers = [(b"content-type", b"text/plain")]
    await send({"type": "http.response.start", "status": 200, "headers": headers})
    await send({"type": "http.response.body", "body": b"hello"})


async def fake_server():
    async def receive():
        return {"type": "http.request", "body": b"", "more_body": False}

    async def send(message):
        print(message["type"], message.get("body", b""))

    await tiny_app({"type": "http", "method": "GET", "path": "/"}, receive, send)


asyncio.run(fake_server())
```

Output:
```text
http GET /
http.response.start b''
http.response.body b'hello'
```

This is all that a server such as Uvicorn does with your app: it reads HTTP, builds the scope and calls you. WebSockets use the same three arguments with other message types, which the older standard **WSGI** cannot do. WSGI is a plain synchronous call for one request and one response.

A middleware can be written at this level: a class with `__init__(self, app)` and `async def __call__(self, scope, receive, send)`. It is more work than `@app.middleware("http")`, but it is faster, handles WebSockets, and does not get in the way of streamed responses. Use it for busy services.

### Middleware or dependency?

Use a middleware for things about HTTP that concern every request. Use a dependency for things about your application, such as the user, since it can choose endpoints, get typed values and appear in the docs.

### Exercise

Write a middleware that answers 503 with `{"detail": "Closed for repairs"}` for every path except `/health` while the variable `closed` is true.

### Solution

```python
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.testclient import TestClient

app = FastAPI()
closed = True


@app.middleware("http")
async def repairs(request: Request, call_next):
    if closed and request.url.path != "/health":
        return JSONResponse({"detail": "Closed for repairs"}, status_code=503)
    return await call_next(request)


@app.get("/health")
def health():
    return "ok"


client = TestClient(app)
print(client.get("/health").status_code, client.get("/books").status_code)
```

Output:
```text
200 503
```

A middleware may answer without calling `call_next`. It returns a response object here. Raising `HTTPException` in a middleware does not work as expected, because the layer that turns it into a response lies further inside.

### Key points

- A middleware sees every request and response, also those without an endpoint.
- The middleware that is added last is the outermost layer.
- CORS tells browsers which other origins may read your answers. It does not protect the server.
- ASGI is a callable with `scope`, `receive` and `send`, and it supports WebSockets, unlike WSGI.

### Questions

Question: The front end shows a CORS error, but curl works. Why?
Answer: CORS is enforced by the browser only. The API does not send the header that allows the page's origin, so the browser hides the answer. Add the exact origin to CORSMiddleware, and check the server log, since a crash also gives an answer without the header.

Question: You add middleware A and then middleware B. Which one sees the request first?
Answer: B. Each added middleware wraps the ones before it, so the last one is the outermost. It sees the request first and the response last.

Question: When do you choose a middleware over a dependency?
Answer: For work on every request at the level of HTTP, such as request ids, timing, compression or host checks. For things that belong to certain endpoints, such as the current user, a dependency is better: it is typed, documented and easy to replace in tests.

Question: What can ASGI do that WSGI cannot?
Answer: ASGI is asynchronous and works with messages, so one process can hold many waiting requests, long streams and WebSocket connections. WSGI is one synchronous call that takes a request and returns a response.

## Forms and file uploads
Not every client sends JSON. An HTML form sends its fields in another format, and files need a format of their own. For both, FastAPI uses the package `python-multipart`, which comes with `fastapi[standard]`. Without it, an endpoint with a form raises an error at startup.

### Form fields

A browser sends a simple form as `application/x-www-form-urlencoded`, which looks like a query string in the body. Mark each field with `Form()`, or put all fields in a model.

```python
from typing import Annotated

from fastapi import FastAPI, Form
from pydantic import BaseModel, Field

app = FastAPI()


class ContactForm(BaseModel):
    email: str
    message: Annotated[str, Field(min_length=10, max_length=2000)]
    newsletter: bool = False


@app.post("/contact", status_code=202)
def contact(form: Annotated[ContactForm, Form()]):
    return {"received_from": form.email}
```

Give a checkbox a default of `False`. A browser does not send an empty checkbox at all.

A request has one body in one format, so an endpoint cannot take a form and a JSON model at the same time. If you need structured data next to a file, send it as a text field with JSON in it, and check it with `Model.model_validate_json`.

### Files

A form with a file is sent as `multipart/form-data`: the body is cut into parts, and each has its own small headers.

```python
from typing import Annotated

from fastapi import FastAPI, Form, HTTPException, UploadFile

app = FastAPI()
MAX_BYTES = 2_000_000


@app.post("/covers")
def upload_cover(file: UploadFile, book_id: Annotated[int, Form()]):
    if file.content_type not in {"image/png", "image/jpeg"}:
        raise HTTPException(status_code=415, detail="Send a PNG or JPEG")
    data = file.file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(status_code=413, detail="The file is too large")
    return {"book_id": book_id, "name": file.filename, "bytes": len(data)}
```

`UploadFile` has `filename`, `content_type`, `size` and the open file in `file`. Small files stay in memory, and larger ones go to a temporary file on disk, so a big upload does not fill the memory by itself. In an `async def` endpoint, use `await file.read()` instead. For several files, declare `files: list[UploadFile]`.

The type `bytes` with `File()` also works, but it loads the whole file into memory. Prefer `UploadFile`.

Try it with curl:

```bash
curl -F "file=@cover.png" -F "book_id=7" http://127.0.0.1:8000/covers
```

`-F` builds a multipart request. Do not set the `Content-Type` header yourself. It must contain a random boundary text that separates the parts, and the client creates it. This is the most common reason for a 422 with uploads from JavaScript: send the `FormData` object and leave the header alone.

### Copy in pieces

Never read a file of unknown size with one `read()`. Copy it in blocks and count.

```python
import io


class TooLarge(Exception):
    pass


def copy_limited(source, target, limit: int, block: int = 65536) -> int:
    total = 0
    while chunk := source.read(block):
        total += len(chunk)
        if total > limit:
            raise TooLarge(total)
        target.write(chunk)
    return total


print(copy_limited(io.BytesIO(b"x" * 100), io.BytesIO(), limit=150, block=40))
try:
    copy_limited(io.BytesIO(b"x" * 500), io.BytesIO(), limit=150, block=40)
except TooLarge as error:
    print("stopped after", error)
```

Output:
```text
100
stopped after 160
```

The endpoint, however, starts only when the whole upload has arrived, because FastAPI reads the form first. So a limit inside the endpoint saves memory but not disk or time. Stop large bodies earlier: in the proxy in front of the app, and with `FastAPI(max_body_size=...)` in recent versions, which answers 413.

### Uploads are dangerous

Everything about an upload is chosen by the sender.

- **The name.** `../../app/main.py` could overwrite your code. Never use it as a path. Make your own name, for example a UUID, and keep the original only as text to show.
- **The content type.** It is only a claim. Check the first bytes of the file, or open the image with a library.
- **The content.** An HTML or SVG file that you serve from your own domain can run scripts in your visitors' browsers. Serve uploads as a download, or from a separate domain.
- **The place.** Do not store uploads in the folder of the app. A container loses them at the next deployment, and two servers do not share a disk. Use object storage.

For large files, a common design lets the client upload directly to object storage. Your API creates a **presigned URL**, an address that allows one upload for a few minutes, and stores only the key of the file. The data does not pass through your app at all.

### Sending files

`FileResponse(path, filename="report.csv")` sends a file from disk in pieces. With `filename`, the browser offers a download. For a file that you create on the fly, return a `StreamingResponse`, which a later lesson covers. Again, never build the path from user input. Look up the file by id in the database and take the path from there.

### Exercise

Write `safe_name(original)`, which gives a storage name for an upload: 32 random hex characters plus the extension, if it is `.png`, `.jpg` or `.pdf` in any case. For any other extension it raises `ValueError`. Show the extension that it gives for `"../../Me.PNG"` and what happens with `"run.exe"`.

### Solution

```python
from pathlib import PurePosixPath
from uuid import uuid4

ALLOWED = {".png", ".jpg", ".pdf"}


def safe_name(original: str) -> str:
    extension = PurePosixPath(original).suffix.lower()
    if extension not in ALLOWED:
        raise ValueError(f"not allowed: {extension or 'no extension'}")
    return uuid4().hex + extension


name = safe_name("../../Me.PNG")
print(len(name), name[-4:])
try:
    safe_name("run.exe")
except ValueError as error:
    print(error)
```

Output:
```text
36 .png
not allowed: .exe
```

Only the extension is taken from the input, and only from a short list of allowed ones. The folders in the name have no effect.

### Key points

- `Form()` reads form fields, and `UploadFile` gives a file without loading it all into memory.
- A request has one body format, so a form and a JSON body cannot be combined.
- Limit the size in the proxy or with `max_body_size`, and read files in blocks.
- Never trust the name or the content type of an upload, and store files under your own names.

### Questions

Question: Why use UploadFile instead of bytes for an upload?
Answer: With bytes the whole file is in memory. UploadFile keeps small files in memory and moves larger ones to a temporary file, and you can read it in pieces. It also gives the name and the claimed content type.

Question: What is wrong with `open("uploads/" + file.filename, "wb")`?
Answer: The client chooses the name. With `../` in it, the file can land outside the folder and overwrite something, and two users with the same name overwrite each other. Create your own random name and store the original name as data.

Question: A form upload from JavaScript fails with 422 although all fields are there. What do you check?
Answer: Whether the code sets the Content-Type header by hand. Multipart needs a boundary in that header, which the browser adds itself. Remove the header and pass the FormData object as the body.

Question: How do you handle uploads of several gigabytes?
Answer: Do not send them through the API. The API checks the user and returns a presigned URL for object storage, the client uploads there directly, and then it reports the file's key. The app keeps no large files and no long connections.
