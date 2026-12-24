---
title: Data in and out
level: basic
---

## Field rules, defaults and dumping models
Types alone let bad data through. A price of -5 is a fine float, and an empty text is a fine title. This lesson adds rules to fields, and shows how to turn models back into plain data.

### Rules with Field

`Field` holds the rules of one field. You attach it with `Annotated`, as with `Query` in the path parameters.

```python
from decimal import Decimal
from typing import Annotated

from pydantic import BaseModel, Field, ValidationError


class NewBook(BaseModel):
    title: Annotated[str, Field(min_length=1, max_length=200)]
    price: Annotated[Decimal, Field(gt=0, max_digits=6, decimal_places=2)]
    isbn: Annotated[str, Field(pattern=r"^\d{13}$")]
    tags: Annotated[list[str], Field(max_length=5)] = []


try:
    NewBook(title="", price="9.999", isbn="123")
except ValidationError as error:
    for item in error.errors():
        print(item["loc"][0], "-", item["msg"])
```

Output:
```text
title - String should have at least 1 character
price - Decimal input should have no more than 2 decimal places
isbn - String should match pattern '^\d{13}$'
```

| Rule | Works on | Meaning |
|---|---|---|
| `gt`, `ge`, `lt`, `le` | numbers, dates | greater, greater or equal, less, less or equal |
| `multiple_of` | numbers | for example steps of 5 |
| `min_length`, `max_length` | text, lists, dicts | number of characters or items |
| `pattern` | text | a regular expression that must be found in the text |
| `max_digits`, `decimal_places` | Decimal | size of an exact number |

`pattern` searches anywhere in the text, so begin with `^` and end with `$` when the whole text must fit.

Use `Decimal` for money, not `float`. A float cannot hold 0.1 exactly, and small errors add up. Pydantic writes a `Decimal` to JSON as text, such as `"9.50"`, so no reader loses digits.

### Defaults

A field with a default is optional. For a value that must be made fresh for each object, give a function with `default_factory`:

```python
from datetime import UTC, datetime
from typing import Annotated
from uuid import UUID, uuid4

from pydantic import BaseModel, Field


class Order(BaseModel):
    id: Annotated[UUID, Field(default_factory=uuid4)]
    created: Annotated[datetime, Field(default_factory=lambda: datetime.now(UTC))]


print(Order().id != Order().id)
```

Output:
```text
True
```

A common mistake is `created: datetime = datetime.now(UTC)`. This runs once, when the class is made, so every order would get the start time of the server.

Defaults are not checked. `age: int = "none"` raises no error, and you find a text where you expected a number.

### Other names in JSON

Python uses `page_count`, and many JavaScript clients want `pageCount`. An **alias** gives a field its name in the JSON. You can set it for all fields at once.

```python
from pydantic import BaseModel, ConfigDict
from pydantic.alias_generators import to_camel


class Book(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    title: str
    page_count: int


book = Book.model_validate({"title": "Tides", "pageCount": 310})
print(book.page_count)
print(book.model_dump())
print(book.model_dump_json(by_alias=True))
print(Book(title="Dunes", page_count=90).title)
```

Output:
```text
310
{'title': 'Tides', 'page_count': 310}
{"title":"Tides","pageCount":310}
Dunes
```

`populate_by_name=True` lets your own Python code use the normal name too. FastAPI writes responses with the alias.

### From a model to plain data

`model_dump()` gives a dict with Python values. `model_dump(mode="json")` gives a dict with values that JSON knows, so a date becomes text. `model_dump_json()` gives the JSON text itself. Useful options are:

- `include` and `exclude`: choose the fields.
- `exclude_none=True`: leave out fields that are None.
- `exclude_unset=True`: leave out fields that were never sent, so that defaults do not appear.

The last one is the key to partial updates. A client that sends only a new price must not reset all other fields to their defaults.

```python
from pydantic import BaseModel


class BookChange(BaseModel):
    title: str | None = None
    price: float | None = None
    subtitle: str | None = None


stored = {"title": "Tides", "price": 8.0, "subtitle": "A year at sea"}
change = BookChange.model_validate({"price": 9.5, "subtitle": None})
print(change.model_dump())
print(change.model_dump(exclude_unset=True))
print(stored | change.model_dump(exclude_unset=True))
```

Output:
```text
{'title': None, 'price': 9.5, 'subtitle': None}
{'price': 9.5, 'subtitle': None}
{'title': 'Tides', 'price': 9.5, 'subtitle': None}
```

The title was not sent, so it stays. The subtitle was sent as `null`, so it is cleared. The attribute `model_fields_set` holds the names that were sent.

### Changing an object later

After creation, `book.price = "abc"` is not checked by default. Set `validate_assignment=True` in the configuration if you want that, or `frozen=True` to forbid changes. `book.model_copy(update={"price": 5})` makes a changed copy, also without a check. Treat such code as trusted, and check data at the border of your program.

### Exercise

Make a model `Coupon`: `code` has 4 to 12 characters, only capital letters and digits, and `percent` is a whole number from 1 to 90. `note` may be missing. Print the dump of a coupon without a note in which only fields that were sent appear, and the errors for the code `"ab"` with 95 percent.

### Solution

```python
from typing import Annotated

from pydantic import BaseModel, Field, ValidationError


class Coupon(BaseModel):
    code: Annotated[str, Field(pattern=r"^[A-Z0-9]{4,12}$")]
    percent: Annotated[int, Field(ge=1, le=90)]
    note: str | None = None


print(Coupon(code="SPRING", percent=20).model_dump(exclude_unset=True))
try:
    Coupon(code="ab", percent=95)
except ValidationError as error:
    print([(e["loc"][0], e["type"]) for e in error.errors()])
```

Output:
```text
{'code': 'SPRING', 'percent': 20}
[('code', 'string_pattern_mismatch'), ('percent', 'less_than_equal')]
```

The pattern contains the length as well, so one rule covers both demands.

### Key points

- `Field` adds limits, patterns, aliases and default factories to a field.
- Use `Decimal` for money, and a `default_factory` for values such as the current time.
- `model_dump(exclude_unset=True)` shows only what the client sent, which partial updates need.
- Defaults and later assignments are not checked unless you ask for it.

### Questions

Question: Why is `created: datetime = datetime.now()` a bug in a model?
Answer: The default is computed once, when Python reads the class. Every object then gets the same old time. Use `Field(default_factory=...)`, which calls the function for each new object.

Question: In a PATCH endpoint, how do you tell "not sent" apart from "sent as null"?
Answer: Use `model_dump(exclude_unset=True)` or `model_fields_set`. A field that was not sent is missing there, and a field sent as null is present with the value None.

Question: The API must use camelCase, but the Python code should keep snake_case. What do you do?
Answer: Set an alias generator such as to_camel in the model configuration, together with populate_by_name. The JSON then uses camelCase in both directions, and the attributes keep their Python names.

## Custom validators and shared types
Some rules do not fit into `ge` or `pattern`. A name should lose its outer spaces. An end date must come after the start date. For these you write your own check, and Pydantic runs it in the right moment.

### A check for one field

```python
from pydantic import BaseModel, ValidationError, field_validator


class Member(BaseModel):
    name: str
    email: str

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        value = " ".join(value.split())
        if not value:
            raise ValueError("the name is empty")
        return value

    @field_validator("email")
    @classmethod
    def lower_email(cls, value: str) -> str:
        return value.lower()


print(Member(name="  Mina   Larsen ", email="Mina@Example.com"))
try:
    Member(name="   ", email="a@example.com")
except ValidationError as error:
    print(error.errors()[0]["type"], "-", error.errors()[0]["msg"])
```

Output:
```text
name='Mina Larsen' email='mina@example.com'
value_error - Value error, the name is empty
```

A **field validator** receives the value and returns the value to store. Two rules matter.

- Always return something. If you forget the `return`, the field becomes `None`.
- Raise `ValueError` for bad data. Pydantic collects it with the other errors. Do not raise an HTTP error here, since the model should not know about HTTP.

By default the function runs **after** the type check, so `value` is a real `str`. With `mode="before"` it gets the raw input, which can be anything. Use that to accept another format, for example the text `"a,b,c"` for a list.

### A check across fields

A **model validator** sees the finished object, so it can compare fields.

```python
from datetime import date
from typing import Self

from pydantic import BaseModel, ValidationError, model_validator


class Booking(BaseModel):
    start: date
    end: date

    @model_validator(mode="after")
    def check_order(self) -> Self:
        if self.end <= self.start:
            raise ValueError("end must be after start")
        return self


try:
    Booking(start="2026-05-04", end="2026-05-01")
except ValidationError as error:
    print(error.errors()[0]["loc"], error.errors()[0]["msg"])
```

Output:
```text
() Value error, end must be after start
```

The place is empty, because the problem belongs to the whole object. In a FastAPI answer it is `["body"]`. An "after" model validator runs only if all fields are valid, so it never sees half an object.

### Types that you can share

If five models need the same clean name, do not copy the validator five times. Put the rule into a type.

```python
from typing import Annotated

from pydantic import AfterValidator, BaseModel, Field, StringConstraints


def not_weekend(day: str) -> str:
    if day in {"saturday", "sunday"}:
        raise ValueError("we are closed at the weekend")
    return day


Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]
Workday = Annotated[
    str, StringConstraints(to_lower=True), AfterValidator(not_weekend)
]
Cents = Annotated[int, Field(ge=0, description="Money in cents")]


class Visit(BaseModel):
    visitor: Name
    day: Workday
    fee: Cents = 0


print(Visit(visitor=" Omar ", day="MONDAY"))
```

Output:
```text
visitor='Omar' day='monday' fee=0
```

Such a named type works in models and also in endpoint parameters. It is the cleanest way to keep rules in one place.

Pydantic has many ready types: `EmailStr` (needs the package `email-validator`), `HttpUrl`, `SecretStr`, which hides its value when printed, `AwareDatetime`, which demands a time zone, and `PositiveInt`.

### Choosing between shapes

A payment is by card or by invoice, and each kind has its own fields. Declare a union, and tell Pydantic which field decides. This is a **discriminated union**.

```python
from typing import Annotated, Literal

from pydantic import BaseModel, Field, TypeAdapter, ValidationError


class Card(BaseModel):
    kind: Literal["card"]
    last_digits: str


class Invoice(BaseModel):
    kind: Literal["invoice"]
    company: str


Payment = Annotated[Card | Invoice, Field(discriminator="kind")]
adapter = TypeAdapter(Payment)
print(adapter.validate_python({"kind": "invoice", "company": "Reef"}))
try:
    adapter.validate_python({"kind": "invoice"})
except ValidationError as error:
    print(error.errors()[0]["loc"], error.errors()[0]["type"])
```

Output:
```text
kind='invoice' company='Reef'
('invoice', 'company') missing
```

Without the discriminator Pydantic tries both shapes, and the error lists the problems of each, which confuses the client. A `TypeAdapter` checks any type, not only models. That is handy for a plain list or a union.

### Computed fields

A value that follows from others should not be stored. Mark a property with `@computed_field`, and it appears in the output:

```python
from pydantic import BaseModel, computed_field


class Line(BaseModel):
    price: int
    quantity: int

    @computed_field
    @property
    def total(self) -> int:
        return self.price * self.quantity


print(Line(price=300, quantity=2).model_dump())
```

Output:
```text
{'price': 300, 'quantity': 2, 'total': 600}
```

### What does not belong in a validator

A validator should look only at the data. "This email is already taken" needs the database. Check it in the endpoint or the service layer, where you have a session, and answer 409. A database call in a validator is slow, hidden, hard to test, and cannot be awaited.

### Exercise

A `Password change` form has `new` and `repeat`. `new` has at least 10 characters, and both must be equal. Print the message for two different long passwords.

### Solution

```python
from typing import Annotated, Self

from pydantic import BaseModel, Field, ValidationError, model_validator


class PasswordChange(BaseModel):
    new: Annotated[str, Field(min_length=10)]
    repeat: str

    @model_validator(mode="after")
    def same(self) -> Self:
        if self.new != self.repeat:
            raise ValueError("the passwords differ")
        return self


try:
    PasswordChange(new="correct-horse", repeat="correct-house")
except ValidationError as error:
    print(error.errors()[0]["msg"])
```

Output:
```text
Value error, the passwords differ
```

The rule needs two fields, so it is a model validator. In a real app, make both fields `SecretStr`, so that the values do not end up in a log.

### Key points

- A field validator checks or changes one value and must return it.
- A model validator with `mode="after"` compares fields of a valid object.
- Rules that repeat belong in a named `Annotated` type.
- A discriminated union picks the shape by one field and gives clear errors.
- Checks that need the database belong outside the model.

### Questions

Question: When do you use mode="before" in a field validator?
Answer: When the raw input must be changed before the type check, for example to split "a,b" into a list. The function then receives anything the client sent, so it must handle other types too. In the usual "after" mode the value already has the right type.

Question: After you added a validator, a field is always None. What went wrong?
Answer: The validator does not return the value. Pydantic stores whatever the function returns, and a function without return gives None.

Question: Why should a validator not check whether an email address is already registered?
Answer: It would need a database call inside the model, which hides slow work, cannot be awaited and makes tests hard. It is also a question about the state of the system, not about the shape of the data. Check it in the service and answer 409.

Question: What is the benefit of a discriminated union over a plain union?
Answer: Pydantic looks at one field, such as kind, and checks only the matching model. It is faster, and the error describes only the shape that the client meant.

## Responses, status codes and headers
What leaves your API needs as much care as what enters it. A database object may hold a password hash. A client wants a clear status code. This lesson covers both.

### The return type is a filter

If you declare a return type, FastAPI checks the result against it and sends **only the fields of that type**.

```python
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import BaseModel

app = FastAPI()


class UserIn(BaseModel):
    email: str
    password: str


class UserOut(BaseModel):
    id: int
    email: str


@app.post("/users", status_code=201, response_model=UserOut)
def create_user(user: UserIn):
    row = {"id": 7, "email": user.email, "password_hash": "x91"}
    return row


client = TestClient(app)
answer = client.post("/users", json={"email": "a@example.com", "password": "pw"})
print(answer.status_code, answer.json())
```

Output:
```text
201 {'id': 7, 'email': 'a@example.com'}
```

The hash is in `row`, but it does not leave the server. This is why you use separate models for input and output. The client sends a password that must never come back, and the answer has an `id` that the client did not choose.

You can write the type in two ways. `def create_user(...) -> UserOut` is shorter. `response_model=UserOut` is for functions that return something else, here a dict, so that a type checker does not complain. If both are present, `response_model` wins.

If the result does not fit, for example because `email` is missing, the client gets a 500 error and your log shows a `ResponseValidationError`. This is right: the fault is in the server, not in the request.

To return database objects, whose data is in attributes and not in dict keys, FastAPI reads the attributes for you. In your own code, `UserOut.model_validate(row)` needs `model_config = ConfigDict(from_attributes=True)`.

### Status codes

| Code | Use |
|---|---|
| 200 | the default: here is your result |
| 201 | something was created |
| 202 | accepted, the work happens later |
| 204 | done, and the answer has no body |
| 303, 307 | look at another address |

Set the normal code in the decorator with `status_code=201`. The module `fastapi.status` has names such as `status.HTTP_201_CREATED`, if you prefer words. With 204, return nothing.

### Headers, cookies and codes at run time

Ask for a parameter of the type `Response`. It is not the final response, only a place to note changes, and you still return your data as usual.

```python
from fastapi import FastAPI, Response
from fastapi.testclient import TestClient

app = FastAPI()
books: dict[int, str] = {}


@app.put("/books/{book_id}")
def save_book(book_id: int, title: str, response: Response):
    if book_id not in books:
        response.status_code = 201
        response.headers["Location"] = f"/books/{book_id}"
    books[book_id] = title
    return {"id": book_id, "title": title}


client = TestClient(app)
first = client.put("/books/5?title=Tides")
second = client.put("/books/5?title=Tides+II")
print(first.status_code, first.headers["location"])
print(second.status_code, "location" in second.headers)
```

Output:
```text
201 /books/5
200 False
```

For cookies there is `response.set_cookie("session", value, httponly=True, secure=True, samesite="lax")`. `httponly` hides the cookie from JavaScript, and `secure` sends it only over HTTPS.

### Returning a response object

You can also build the final response yourself. Then FastAPI does not check or filter it, so you are responsible for everything in it.

| Class | For |
|---|---|
| `JSONResponse` | JSON with your own status or headers |
| `HTMLResponse`, `PlainTextResponse` | a page or plain text |
| `RedirectResponse` | send the client to another address (307 by default) |
| `FileResponse` | a file from disk, sent in pieces |
| `StreamingResponse` | data that you produce step by step |

```python
from fastapi import FastAPI
from fastapi.responses import PlainTextResponse, RedirectResponse
from fastapi.testclient import TestClient

app = FastAPI()


@app.get("/robots.txt", response_class=PlainTextResponse)
def robots() -> str:
    return "User-agent: *\nDisallow: /admin"


@app.get("/home")
def old_home():
    return RedirectResponse("/", status_code=308)


client = TestClient(app, follow_redirects=False)
print(client.get("/robots.txt").text.splitlines()[0])
print(client.get("/home").status_code, client.get("/home").headers["location"])
```

Output:
```text
User-agent: *
308 /
```

After a form is sent with POST, redirect with 303, which makes the browser load the next page with GET. The default 307 repeats the POST.

`JSONResponse` accepts only values that the `json` module knows. A `datetime` or a model fails. Run them through `jsonable_encoder` from `fastapi.encoders` first, or simply return the model and let FastAPI do it.

### Smaller answers

`response_model_exclude_none=True` in the decorator drops fields that are None. `response_model_exclude_unset=True` drops those that were never set. Think before you use them: clients find it easier when the same fields are always there.

### Exercise

`GET /members/{id}` returns a member from the dict `{1: {"id": 1, "name": "Mina", "phone": "555-0100"}}`. The public answer must not contain the phone number. Give the endpoint a return model, and show the answer.

### Solution

```python
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import BaseModel

app = FastAPI()
members = {1: {"id": 1, "name": "Mina", "phone": "555-0100"}}


class MemberOut(BaseModel):
    id: int
    name: str


@app.get("/members/{member_id}", response_model=MemberOut)
def read_member(member_id: int):
    return members[member_id]


print(TestClient(app).get("/members/1").json())
```

Output:
```text
{'id': 1, 'name': 'Mina'}
```

If someone adds a private field to the data next year, it stays private, because the model lists what may leave. The opposite, a list of fields to hide, fails when a field is forgotten.

### Key points

- The return type or `response_model` checks the result and removes fields that it does not list.
- Use separate models for input and output.
- A result that does not fit gives 500, because the server is at fault.
- A returned `Response` object is sent as it is, without check or filter.

### Questions

Question: Why use one model for creating a user and another for returning one?
Answer: The input holds a password that must never be sent back, and the output has fields such as an id that the client does not choose. The output model also protects you, because FastAPI drops everything that it does not list.

Question: Why is a response that does not match its model a 500 and not a 422?
Answer: 422 means that the client sent something wrong. Here the request was fine and our own code produced a wrong result, which is a server error. The details go to the log and not to the client.

Question: What do you lose when an endpoint returns a JSONResponse directly?
Answer: FastAPI sends it as it is. There is no check and no filtering by the return model, and values such as datetime must be converted first. Use it only when you need full control.

Question: Which status do you use for a redirect after a form was sent, and why?
Answer: 303. It tells the browser to load the new address with GET. The default of RedirectResponse is 307, which repeats the POST with its body.

## Errors and exception handlers
Things go wrong in every API: the book does not exist, the name is taken, the database is down. A good API tells the client what happened, in one form, without showing its inside.

### HTTPException

Raise an `HTTPException` to stop and answer with an error.

```python
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient

app = FastAPI()
books = {1: "Tides"}


@app.get("/books/{book_id}")
def read_book(book_id: int):
    if book_id not in books:
        raise HTTPException(status_code=404, detail="Book not found")
    return {"title": books[book_id]}


client = TestClient(app)
answer = client.get("/books/9")
print(answer.status_code, answer.json())
```

Output:
```text
404 {'detail': 'Book not found'}
```

It is an exception, so `raise` it. If you `return` it by mistake, the client gets no error status. `detail` can also be a dict or a list. Extra headers go into `headers={...}`, for example `WWW-Authenticate` with a 401.

| Code | Say it when |
|---|---|
| 400 | the request makes no sense in a way that no other code fits |
| 401 | we do not know who you are |
| 403 | we know you, and you may not do this |
| 404 | no such thing, or none that you may know about |
| 409 | the request clashes with the present state, such as a name that is taken |
| 422 | the data has the wrong shape or breaks a rule |
| 429 | too many requests |
| 500, 503 | we failed, or we are not available at the moment |

### Errors of your own domain

Business code should not know about HTTP. A function that lends a book may be used by an endpoint, a script or a queue worker. Let it raise its own exception, and translate it in one place with an **exception handler**.

```python
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.testclient import TestClient


class OutOfStock(Exception):
    def __init__(self, title: str):
        self.title = title


def lend(title: str, copies: int) -> int:
    if copies == 0:
        raise OutOfStock(title)
    return copies - 1


app = FastAPI()


@app.exception_handler(OutOfStock)
async def out_of_stock(request: Request, exc: OutOfStock) -> JSONResponse:
    body = {"code": "out_of_stock", "message": f"No copy of {exc.title} is left"}
    return JSONResponse(body, status_code=409)


@app.post("/loans")
def create_loan(title: str):
    return {"left": lend(title, copies=0)}


answer = TestClient(app).post("/loans?title=Tides")
print(answer.status_code, answer.json())
```

Output:
```text
409 {'code': 'out_of_stock', 'message': 'No copy of Tides is left'}
```

The endpoint stays short, and every endpoint that lends books gives the same answer. A handler for a base class also catches its subclasses, so one `ShopError` with a status and a code in each subclass can cover a whole application.

### Changing the validation answer

FastAPI raises `RequestValidationError` when input does not fit, and its own handler makes the 422 body. Replace the handler if your API promises another form.

```python
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.testclient import TestClient

app = FastAPI()


@app.exception_handler(RequestValidationError)
async def bad_input(request: Request, exc: RequestValidationError):
    fields = [
        {"field": ".".join(str(part) for part in e["loc"][1:]), "message": e["msg"]}
        for e in exc.errors()
    ]
    body = {"code": "invalid_input", "fields": fields}
    return JSONResponse(body, status_code=422)


@app.get("/books")
def books(limit: int = 10):
    return limit


print(TestClient(app).get("/books?limit=all").json()["fields"][0]["field"])
```

Output:
```text
limit
```

The default body repeats the value that was sent, in `input`. For a login form that would send a password back and perhaps into a log. Your own handler, as here, can leave it out.

To change the form of every `HTTPException` as well, register a handler for `StarletteHTTPException`, which is `HTTPException` from `starlette.exceptions`. The one of FastAPI inherits from it, and the 404 for unknown paths is of the Starlette kind. A handler for only the FastAPI class would miss it.

### Unexpected errors

A bug, such as a `KeyError`, becomes a 500 with the plain text `Internal Server Error`. The traceback goes to the server log only. Keep it that way. A traceback in the answer tells an attacker about your files and libraries. That is also why `debug=True` must never be on in production.

The test client raises such exceptions in your test, so you see the traceback at once. To test the 500 answer itself, use `TestClient(app, raise_server_exceptions=False)`.

> Do not write `except Exception: raise HTTPException(400)`. It hides real bugs and blames the client for them. Catch the errors that you expect, and let the others through.

### Exercise

`POST /accounts/{name}/withdraw?amount=50` takes money from `{"mina": 30}`. Raise your own `NotEnoughMoney(missing)` in a plain function, and turn it into a 409 with the code `not_enough_money` and the missing amount.

### Solution

```python
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.testclient import TestClient

app = FastAPI()
accounts = {"mina": 30}


class NotEnoughMoney(Exception):
    def __init__(self, missing: int):
        self.missing = missing


def withdraw(name: str, amount: int) -> int:
    if amount > accounts[name]:
        raise NotEnoughMoney(amount - accounts[name])
    accounts[name] -= amount
    return accounts[name]


@app.exception_handler(NotEnoughMoney)
async def not_enough(request: Request, exc: NotEnoughMoney):
    body = {"code": "not_enough_money", "missing": exc.missing}
    return JSONResponse(body, status_code=409)


@app.post("/accounts/{name}/withdraw")
def take(name: str, amount: int):
    return {"balance": withdraw(name, amount)}


print(TestClient(app).post("/accounts/mina/withdraw?amount=50").json())
```

Output:
```text
{'code': 'not_enough_money', 'missing': 20}
```

`withdraw` can be tested without any web code, and the word "409" stands in one place.

### Key points

- Raise `HTTPException` for simple cases, and never return it.
- Business code raises its own exceptions, and a handler turns them into responses.
- `RequestValidationError` has a handler that you can replace to change the 422 body.
- Unknown errors give 500 without details for the client and a traceback in the log.

### Questions

Question: What is the difference between 401 and 403?
Answer: 401 means that the server does not know who is calling, because the proof is missing or invalid. 403 means that the caller is known but has no right to do this. Signing in again helps only with 401.

Question: Why should a service function raise its own exception instead of HTTPException?
Answer: The function may also run in a script or a worker, where HTTP has no meaning. Its own exception describes the business problem, and one exception handler decides how the API shows it. Tests become simpler too.

Question: You registered a handler for FastAPI's HTTPException, but unknown paths still give the old error body. Why?
Answer: The 404 for unknown paths is raised by Starlette with its own HTTPException class, the parent of the FastAPI one. Register the handler for the Starlette class, and it covers both.

Question: What is a security problem of the default 422 body?
Answer: It contains the rejected input. For a login or a card form, private values go back to the client and may land in logs. A custom handler can return only the field and the message.
