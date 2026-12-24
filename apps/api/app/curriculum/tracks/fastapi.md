---
title: FastAPI
group: frameworks
summary: Build typed Python APIs with validation, dependencies and async done correctly.
aliases: Fast API, FastAPI Python
---

# Basic

## Type hints define the endpoint
In FastAPI you write a normal function and put a decorator with the HTTP method and path on it. The type hints do real work. A name that also appears in the path is a path parameter, and other simple parameters are read from the query string. FastAPI converts the text to the type you asked for and answers with status 422 if it cannot. From the same hints it creates an OpenAPI description and interactive docs at `/docs`. Order matters for similar paths: put `/users/me` before `/users/{user_id}`, because the first match wins.

```python
from fastapi import FastAPI

app = FastAPI()


@app.get("/books/{book_id}")
def read_book(book_id: int, details: bool = False):
    return {"id": book_id, "details": details}
```

Question: What happens when a client calls /books/abc and book_id has the type int?
Answer: FastAPI tries to convert the text to an integer, fails, and returns status 422 with a message about the field. Your function is not called.

## Request bodies with Pydantic
For JSON input, describe the shape as a Pydantic model and use it as a parameter type. FastAPI reads the body, checks every field and gives you a real object. Rules such as a minimum length go in `Field`. All problems are reported in one response, with the place of each error. By default, fields that the model does not know are ignored. Set `extra="forbid"` if a client should get an error for them, for example to catch a spelling mistake in an optional field.

```python
from typing import Annotated
from fastapi import FastAPI
from pydantic import BaseModel, ConfigDict, Field

app = FastAPI()


class NewBook(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: Annotated[str, Field(min_length=1, max_length=200)]
    pages: Annotated[int, Field(gt=0)]
    subtitle: str | None = None


@app.post("/books", status_code=201)
def create_book(book: NewBook):
    return {"title": book.title, "pages": book.pages}
```

Question: A client sends an extra field that your Pydantic model does not list. What happens by default?
Answer: The extra field is ignored and the request succeeds. If you want an error, configure the model to forbid extra fields.

## Response models hide private fields
The return type of an endpoint, or `response_model`, describes what leaves your API. FastAPI checks the result against it and drops every field that is not listed. This protects you when the internal object has more data than the client may see, such as a password hash. Use separate models for input and output, because they are rarely the same: the client sends a password but must never get it back. If your result does not fit the model, the client gets a 500 error, since that is a bug on the server side.

```python
class UserIn(BaseModel):
    email: str
    password: str


class UserOut(BaseModel):
    id: int
    email: str


@app.post("/users", response_model=UserOut, status_code=201)
def create_user(data: UserIn):
    return user_store.create(data.email, hash_password(data.password))
```

Question: Why use one model for creating a user and another for returning one?
Answer: The input contains a password that must never be sent back, and the output has fields such as an id that the client does not choose. The output model makes FastAPI remove everything that is not listed.

# Intermediate

## Dependencies share setup work
Many endpoints need the same things, such as a database session or the current user. Write a function that provides it and ask for it with `Depends`. FastAPI calls it before your endpoint and passes the result. Dependencies can use other dependencies, and within one request each is called once and its result is reused. If one raises an `HTTPException`, the endpoint does not run, so it is a good place for access checks.

A dependency that uses `yield` can clean up after itself. The code after `yield` runs when the request is done, also after an error, so the session is always closed.

```python
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


DbSession = Annotated[Session, Depends(get_db)]


def current_user(db: DbSession, token: Annotated[str, Depends(oauth2_scheme)]):
    user = find_user_by_token(db, token)
    if user is None:
        raise HTTPException(status_code=401, detail="Please sign in")
    return user


@app.get("/me", response_model=UserOut)
def read_me(user: Annotated[User, Depends(current_user)]):
    return user
```

Question: Why put the login check in a dependency instead of in each endpoint?
Answer: The check is written once and reused, and it runs before the endpoint. If it raises an error, the endpoint never runs, and it is easy to see in the signature which endpoints need a user.

## async def and def are not the same
FastAPI runs an `async def` endpoint directly on the event loop. It runs a plain `def` endpoint in a pool of threads. So a plain function may block safely, while a blocking call inside `async def` stops every other request in that process. This is a very common bug: `requests.get` or `time.sleep` in an async endpoint works in tests and then freezes under load.

The rule is simple. Use `async def` only when everything slow inside it is awaited, with async libraries. Otherwise use `def`. The thread pool has a limited size, so many slow `def` endpoints can use up all threads and make later requests wait.

```python
import httpx


@app.get("/rates")
async def rates():
    async with httpx.AsyncClient(timeout=5) as client:
        res = await client.get("https://api.example.com/rates")
    res.raise_for_status()
    return res.json()


@app.get("/report")
def report(db: DbSession):
    return build_report(db)  # blocking code is fine here
```

Question: Why can one blocking call in an async endpoint slow down unrelated requests?
Answer: Async endpoints all share one event loop thread. While a call blocks that thread, no other request in the process can continue. Use an async library, or a plain def endpoint that runs in the thread pool.

## Testing with dependency overrides
`TestClient` calls your app inside the test process, without a running server. You send a request and check the status and the JSON, so the test covers routing, validation and the response model together. Because endpoints get their resources through `Depends`, a test can replace them. Put a fake function in `app.dependency_overrides` under the original function. The key must be the function that the endpoint depends on, not its result. Clear the overrides after each test, or they leak into the next one. Test failure cases too, such as a missing field or a user without rights.

```python
import pytest
from fastapi.testclient import TestClient
from app.main import app, current_user


@pytest.fixture
def client():
    app.dependency_overrides[current_user] = lambda: User(id=7, email="test@example.com")
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


def test_me_hides_private_fields(client):
    res = client.get("/me")
    assert res.status_code == 200
    assert res.json() == {"id": 7, "email": "test@example.com"}
```

Question: How can you test an endpoint that needs a signed-in user without a real login?
Answer: Override the dependency that returns the current user with a function that returns a test user. The endpoint code stays the same. Clear the override after the test.

# Advanced

## Lifespan and shared resources
Some objects should exist once per process: an HTTP client with its connection pool, a database engine or a loaded machine learning file. Creating them per request is slow and can use up connections. Creating them at import time can fail in tests, or tie them to the wrong event loop. The `lifespan` function is the right place. The code before `yield` runs once before the first request, and the code after it runs at shutdown.

Remember that each worker process runs its own lifespan. With four workers you have four pools, so the total number of database connections is the pool size times the number of workers and machines. For the same reason, a counter or cache in memory is not shared between workers.

```python
from contextlib import asynccontextmanager
import httpx
from fastapi import FastAPI, Request


@asynccontextmanager
async def lifespan(app: FastAPI):
    async with httpx.AsyncClient(timeout=5) as client:
        app.state.http = client
        yield


app = FastAPI(lifespan=lifespan)


@app.get("/status")
async def status(request: Request):
    res = await request.app.state.http.get("https://api.example.com/status")
    return {"upstream": res.status_code}
```

Question: Your pool size is 10, you run 4 workers on 3 machines, and the database refuses connections. Why?
Answer: Each worker process has its own pool, so the app can open 10 times 4 times 3, or 120 connections. Use smaller pools, fewer workers, or a shared connection pooler in front of the database.

## Background tasks or a real queue
`BackgroundTasks` runs a function after the response has been sent. It is handy for small work, such as writing a log entry. But it runs in the same process. If that process restarts, the task is lost, and there are no retries and no record of a failure. A heavy task also takes time and threads away from normal requests.

For work that must happen, such as a payment follow-up or a long video job, save a job in a queue with a separate worker. Return status 202 with an id, so the client can ask about progress. Queue systems may deliver a job more than once, so make the job safe to repeat, for example by checking an operation id before you act.

```python
@app.post("/exports", status_code=202)
def start_export(user: Annotated[User, Depends(current_user)], db: DbSession):
    job = ExportJob(user_id=user.id, status="waiting")
    db.add(job)
    db.commit()
    queue.enqueue("make_export", job_id=job.id)
    return {"job_id": job.id}


@app.post("/feedback", status_code=204)
def feedback(text: str, tasks: BackgroundTasks):
    tasks.add_task(write_audit_line, text)
```

Question: When is BackgroundTasks not good enough?
Answer: It is not enough when the work must not be lost or takes a long time. The task lives in the web process, so a restart loses it and there are no retries. Use a queue with a separate worker for that.

## Workers, CPU work and slow endpoints
Before you tune, find out what the endpoint waits for. If it waits on input and output, async code lets one process hold many requests. If it calculates in pure Python, async does not help, and threads help little in the standard build, because the global interpreter lock lets one thread run Python code at a time. Use more worker processes, a process pool or a separate service. Some libraries release the lock during heavy native work, and then threads do help.

More workers use more memory and more database connections, so set the count from measurements. Common hidden costs are N+1 queries, large lists returned without paging, and validating very large responses. Always set timeouts on outside calls. Without them, one slow partner service fills your threads or connections and takes your API down too.

```bash
uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 4
```

Question: An endpoint resizes images in pure Python and is slow under load. Will changing it to async def help?
Answer: No, it will make things worse, because the calculation then blocks the event loop for all requests. CPU work needs more processes, a process pool or a separate worker service.
