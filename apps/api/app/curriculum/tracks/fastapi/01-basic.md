---
title: The basics
level: basic
---

## Type hints define the endpoint
In FastAPI you write a normal function and put a decorator with the HTTP method and path on it. The type hints do real work. A name that also appears in the path is a path parameter, and other simple parameters are read from the query string. FastAPI converts the text to the type you asked for and answers with status 422 if it cannot. From the same hints it creates an OpenAPI description and interactive docs at `/docs`. Order matters for similar paths: put `/users/me` before `/users/{user_id}`, because the first match wins.

```python
from fastapi import FastAPI

app = FastAPI()


@app.get("/books/{book_id}")
def read_book(book_id: int, details: bool = False):
    return {"id": book_id, "details": details}
```

### Key points

- FastAPI tries to convert the text to an integer, fails, and returns status 422 with a message about the field.

### Questions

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

### Key points

- The extra field is ignored and the request succeeds.

### Questions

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

### Key points

- The input contains a password that must never be sent back, and the output has fields such as an id that the client does not choose.

### Questions

Question: Why use one model for creating a user and another for returning one?
Answer: The input contains a password that must never be sent back, and the output has fields such as an id that the client does not choose. The output model makes FastAPI remove everything that is not listed.
