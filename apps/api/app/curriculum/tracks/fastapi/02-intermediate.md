---
title: Going further
level: intermediate
---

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

### Key points

- The check is written once and reused, and it runs before the endpoint.

### Questions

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

### Key points

- Async endpoints all share one event loop thread.

### Questions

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

### Key points

- Override the dependency that returns the current user with a function that returns a test user.

### Questions

Question: How can you test an endpoint that needs a signed-in user without a real login?
Answer: Override the dependency that returns the current user with a function that returns a test user. The endpoint code stays the same. Clear the override after the test.
