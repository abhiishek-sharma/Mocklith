---
title: First steps
level: basic
---

## Your first FastAPI application
A web API is a program that waits for HTTP requests and answers them, mostly with JSON. Writing one by hand means a lot of dull work: read the address, turn text into numbers, check every field, build an error message, and write a description for the people who call you. FastAPI does this work for you. It reads the **type hints** of your Python functions, the notes such as `book_id: int`, and uses them to convert input, check it and describe it.

### Setup

Make a folder with a virtual environment, so that the packages of this project stay apart from others, and install FastAPI in it.

```bash
mkdir bookshop && cd bookshop
python -m venv .venv
source .venv/bin/activate
pip install "fastapi[standard]"
```

On Windows the third line is `.venv\Scripts\activate`. The part in square brackets asks for the useful extras: a server, the `fastapi` command, form support and the test client.

Now write `main.py`:

```python
from fastapi import FastAPI

app = FastAPI(title="Bookshop")


@app.get("/")
def home():
    return {"message": "The shop is open"}
```

`app` is the application object. The line that starts with `@` is a **decorator**. It tells FastAPI: when a request with the method GET arrives for the path `/`, call this function. Such a function with its method and path is called an **endpoint**. The function returns an ordinary dict, and FastAPI turns it into JSON.

### Run it

```bash
fastapi dev main.py
```

This starts a server on your own machine at port 8000. It also watches your files and restarts after each change. Open `http://127.0.0.1:8000/` in a browser and you see the JSON.

Then open `http://127.0.0.1:8000/docs`. FastAPI has built a page that lists every endpoint and lets you try each one. It comes from a machine-readable description of your API in the **OpenAPI** format, which lies at `/openapi.json`. You never write this file. It follows from your code, so it cannot get old.

### Who does what

Several pieces work together, and interviewers like to ask which is which.

| Piece | Job |
|---|---|
| Uvicorn | the server: opens the port, speaks HTTP, calls your app |
| ASGI | the agreed way in which a Python server calls an async app |
| Starlette | the small web framework under FastAPI: routing, requests, responses |
| Pydantic | checks and converts data by type hints |
| FastAPI | joins them: reads your functions, checks input, writes the docs |

**ASGI** stands for Asynchronous Server Gateway Interface. Because it is a standard, you can run the same app with another ASGI server.

`fastapi dev` is for your desk only. `fastapi run` starts without the reloader and accepts connections from other machines. A later lesson shows how to run in production.

### Call the app without a server

For tests, and for the examples in this course, FastAPI has a `TestClient`. It sends requests straight to the app object inside the same program, so nothing needs to listen on a port.

```python
from fastapi import FastAPI
from fastapi.testclient import TestClient

app = FastAPI(title="Bookshop")


@app.get("/")
def home():
    return {"message": "The shop is open"}


client = TestClient(app)
response = client.get("/")
print(response.status_code, response.json())
print(client.get("/toys").status_code)
```

Output:
```text
200 {'message': 'The shop is open'}
404
```

The **status code** says how the request ended. 200 means success, and 404 means that no endpoint has this path.

### When it does not start

- A message that the path or the module `main` cannot be found: you are in the wrong folder, or the file has another name.
- `address already in use`: an old server still runs. Stop it with Ctrl+C or choose `--port 8001`.
- The browser shows `{"detail":"Method Not Allowed"}`: a browser address bar always sends GET, and this path accepts only another method. Use the docs page.

### Exercise

Add an endpoint `GET /health` that returns `{"status": "ok"}` to the app above, and check it with the test client.

### Solution

```python
from fastapi import FastAPI
from fastapi.testclient import TestClient

app = FastAPI()


@app.get("/health")
def health():
    return {"status": "ok"}


print(TestClient(app).get("/health").json())
```

Output:
```text
{'status': 'ok'}
```

Real services nearly always have such an address. A load balancer calls it to learn whether this copy of the app is alive.

### Key points

- An endpoint is a function with a decorator that names the HTTP method and the path.
- FastAPI reads type hints to convert input, check it and write the OpenAPI description.
- Uvicorn is the server, Starlette does the routing, and Pydantic checks the data.
- `fastapi dev` reloads on changes, and `/docs` lets you try every endpoint.

### Questions

Question: What is the difference between FastAPI and Uvicorn?
Answer: Uvicorn is the server. It opens the port, reads HTTP and calls an application through the ASGI standard. FastAPI is the framework in which you write that application. You can run a FastAPI app with another ASGI server without changing its code.

Question: Where does the page at /docs come from?
Answer: FastAPI looks at the paths, parameters, models and return types of your endpoints and builds an OpenAPI description from them, served at /openapi.json. The docs page is a small web program that reads this description. So it changes together with the code.

Question: Which roles do Starlette and Pydantic have in FastAPI?
Answer: Starlette gives the web part: routing, requests, responses, middleware and WebSockets. Pydantic gives the data part: it checks and converts input and output by type hints. FastAPI connects both and adds dependencies and the OpenAPI description.

## Path, query and header parameters
A request carries small pieces of data in several places. In `GET /books/42?details=true`, the 42 is part of the path, and `details=true` is in the **query string** after the question mark. More data travels in headers. Everything arrives as text. FastAPI finds the value, converts it to the type you ask for, and refuses the request if that is not possible.

### Path parameters

A name in curly braces in the path becomes an argument of the function.

```python
from fastapi import FastAPI
from fastapi.testclient import TestClient

app = FastAPI()


@app.get("/books/{book_id}")
def read_book(book_id: int):
    return {"id": book_id, "next": book_id + 1}


client = TestClient(app)
print(client.get("/books/42").json())
bad = client.get("/books/abc")
print(bad.status_code)
error = bad.json()["detail"][0]
print(error["loc"], error["type"])
```

Output:
```text
{'id': 42, 'next': 43}
422
['path', 'book_id'] int_parsing
```

`book_id` is a real integer inside the function. For `abc` the function is never called. The answer has the status 422, and `loc` says where the problem is: in the path, at `book_id`.

**Order matters.** FastAPI checks paths from top to bottom and takes the first that fits. If `/books/{book_id}` stands above `/books/newest`, then `newest` is treated as an id and fails. Put fixed paths first.

A normal path parameter never contains a slash. To accept a whole file path, write `/files/{name:path}`.

### Query parameters

A parameter whose name is not in the path is a query parameter, if its type is simple. With a default value it is optional. Without one it is required.

```python
from typing import Literal

from fastapi import FastAPI
from fastapi.testclient import TestClient

app = FastAPI()


@app.get("/books")
def list_books(
    genre: str,
    limit: int = 10,
    in_stock: bool = False,
    author: str | None = None,
    sort: Literal["title", "price"] = "title",
):
    return [genre, limit, in_stock, author, sort]


client = TestClient(app)
print(client.get("/books?genre=crime&in_stock=yes&sort=price").json())
print(client.get("/books").json()["detail"][0]["msg"])
print(client.get("/books?genre=crime&sort=age").json()["detail"][0]["msg"])
```

Output:
```text
['crime', 10, True, None, 'price']
Field required
Input should be 'title' or 'price'
```

- For `bool`, the texts `true`, `1`, `yes` and `on` mean true.
- `str | None = None` means "may be missing". Note that `| None` alone does not make it optional. The default does.
- `Literal` allows only the listed values. An `Enum` class works too, and it is better when the values are used in many places.

### Rules with Annotated

`Annotated[type, extra]` is standard Python. It attaches more information to a type. FastAPI has a marker for each place: `Path`, `Query`, `Header` and `Cookie`. Each accepts rules such as `ge` (greater or equal) and `max_length`.

```python
from typing import Annotated

from fastapi import Cookie, FastAPI, Header, Path, Query
from fastapi.testclient import TestClient

app = FastAPI()


@app.get("/shelves/{number}")
def shelf(
    number: Annotated[int, Path(ge=1, le=50)],
    tag: Annotated[list[str], Query(max_length=3)] = [],
    page_size: Annotated[int, Query(alias="page-size", le=100)] = 20,
    accept_language: Annotated[str, Header()] = "en",
    theme: Annotated[str, Cookie()] = "light",
):
    return [number, tag, page_size, accept_language, theme]


client = TestClient(app, cookies={"theme": "dark"})
url = "/shelves/7?tag=new&tag=sale&page-size=5"
print(client.get(url, headers={"Accept-Language": "da"}).json())
print(client.get("/shelves/99").json()["detail"][0]["msg"])
```

Output:
```text
[7, ['new', 'sale'], 5, 'da', 'dark']
Input should be less than or equal to 50
```

- A list must be marked with `Query()`, and the client repeats the name: `tag=new&tag=sale`. On a list, `max_length` limits the number of items.
- `alias` gives the public name when it cannot be a Python name.
- For `Header`, underscores become hyphens, so `accept_language` reads `Accept-Language`.

Older code writes `limit: int = Query(20, le=100)`. It still works, but `Annotated` is preferred, because the default stays a real Python default and the type can be reused under a name.

### Many parameters in one model

If a list endpoint has eight filters, put them in a Pydantic model and mark it as `filters: Annotated[BookFilters, Query()]`. The next lesson explains these models.

> Never put secrets into the query string. Addresses are written to logs and stay in the history of the browser. Use a header.

### Exercise

Write `GET /convert/{celsius}`, which returns the temperature in Fahrenheit (`celsius * 9 / 5 + 32`). It refuses values below -273.15. An optional query parameter `digits` from 0 to 4, with the default 1, sets the rounding. `/convert/21.5` gives `{"fahrenheit": 70.7}`.

### Solution

```python
from typing import Annotated

from fastapi import FastAPI, Path, Query
from fastapi.testclient import TestClient

app = FastAPI()


@app.get("/convert/{celsius}")
def convert(
    celsius: Annotated[float, Path(ge=-273.15)],
    digits: Annotated[int, Query(ge=0, le=4)] = 1,
):
    return {"fahrenheit": round(celsius * 9 / 5 + 32, digits)}


client = TestClient(app)
print(client.get("/convert/21.5").json())
print(client.get("/convert/-300").status_code)
```

Output:
```text
{'fahrenheit': 70.7}
422
```

The rules live in the signature, so the function body holds only the calculation, and the docs page shows the limits.

### Key points

- Names in the path are path parameters, and other simple parameters come from the query string.
- A default value makes a parameter optional, not the type `X | None`.
- Input that does not fit gives 422 before your function runs.
- Rules and special places are written with `Annotated` and `Path`, `Query`, `Header` or `Cookie`.
- The first path that fits wins, so fixed paths go above paths with parameters.

### Questions

Question: What happens when a client calls /books/abc and book_id has the type int?
Answer: FastAPI cannot convert the text to an integer, so it answers with status 422 and a body that names the place and the problem. Your function is not called.

Question: `GET /users/me` returns a validation error about an integer. What is the likely cause?
Answer: `/users/{user_id}` is declared before `/users/me`, so it matches first and tries to read "me" as a number. Move the fixed path above the one with the parameter.

Question: Is a query parameter with the type `str | None` optional?
Answer: Not by the type alone. It allows the value None, but the parameter is still required unless it has a default. Write `str | None = None` to make it optional.

Question: How does a client send a list in the query string, and how do you declare it?
Answer: The client repeats the name, as in `?tag=a&tag=b`. The endpoint declares `tag: Annotated[list[str], Query()] = []`. Without Query, FastAPI treats a list as a request body.

## Request bodies with Pydantic models
To create a book, a client sends more than a number in the address. It sends a **request body**, usually JSON. Your code must then answer many questions. Is the title there? Is the price a number, and is it above zero? You could write twenty lines of `if`. In FastAPI you describe the shape once, as a class.

### A model as a parameter

A **Pydantic model** is a class that inherits from `BaseModel` and lists its fields with types.

```python
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import BaseModel

app = FastAPI()


class NewBook(BaseModel):
    title: str
    price: float
    pages: int | None = None


@app.post("/books", status_code=201)
def create_book(book: NewBook):
    return {"title": book.title.upper(), "with_tax": book.price * 1.25}


client = TestClient(app)
print(client.post("/books", json={"title": "Tides", "price": "8"}).json())

bad = client.post("/books", json={"price": "cheap"})
for error in bad.json()["detail"]:
    print(error["loc"], error["type"])
```

Output:
```text
{'title': 'TIDES', 'with_tax': 10.0}
['body', 'title'] missing
['body', 'price'] float_parsing
```

A parameter whose type is a model is read from the body. Inside the function, `book` is an object with real attributes, so your editor can complete `book.title`. The text `"8"` was converted to the number 8.0.

The bad request has two problems, and both are in one answer. The client can fix everything in one go. Each error has `loc` (the place), `type` (a fixed code for programs), `msg` (text for people) and `input` (what was sent).

### Conversion or strict types

By default Pydantic is helpful: `"8"` is accepted for a float, and `8.0` for an int. It does not guess wildly. `8.5` for an int is an error, because data would be lost, and the number 5 for a `str` is an error too. If you want no conversion, set `model_config = ConfigDict(strict=True)` in the model.

### Fields that nobody asked for

What if the client sends `{"title": "Tides", "price": 8, "discount": 90}`? By default the extra field is ignored without a word. That is friendly to newer clients, but it hides spelling mistakes in optional fields: `"page": 300` would disappear. Decide for each API.

```python
from pydantic import BaseModel, ConfigDict, ValidationError


class NewBook(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str
    pages: int | None = None


try:
    NewBook.model_validate({"title": "Tides", "page": 300})
except ValidationError as error:
    print(error.errors()[0]["loc"], error.errors()[0]["msg"])
```

Output:
```text
('page',) Extra inputs are not permitted
```

Models work without FastAPI too. `NewBook.model_validate(data)` checks a dict, and `NewBook.model_validate_json(text)` checks JSON text. A failure raises `ValidationError`. FastAPI catches this error for request data and builds the 422 answer from it.

### Nested data

A field may be another model, a list or a dict. The rules apply at every level.

```python
from pydantic import BaseModel, ValidationError


class Line(BaseModel):
    book_id: int
    quantity: int


class Order(BaseModel):
    customer: str
    lines: list[Line]
    notes: dict[str, str] = {}


data = {"customer": "Mina", "lines": [{"book_id": 1, "quantity": "two"}]}
try:
    Order.model_validate(data)
except ValidationError as error:
    print(error.errors()[0]["loc"])
```

Output:
```text
('lines', 0, 'quantity')
```

The place `('lines', 0, 'quantity')` reads: in `lines`, the first item, its field `quantity`.

A default such as `{}` is safe in a Pydantic model. Unlike a default argument of a Python function, the model copies it for each object.

### Body, path and query together

One endpoint can use all three. In `def update(book_id: int, book: NewBook, notify: bool = False)` for the path `/books/{book_id}`, FastAPI takes `book_id` from the path, `book` from the body and `notify` from the query. The rules are: a name in the path is a path parameter, a model is the body, and any other simple type is a query parameter.

If you declare two models, FastAPI expects a JSON object with one key per parameter, for example `{"book": {...}, "author": {...}}`. For a single number or text in the body, mark it with `Annotated[int, Body()]`.

GET requests should not have a body. Many proxies and clients drop it. Use query parameters there.

> The client must send the header `Content-Type: application/json`. Most tools set it for you. If it is missing, current versions of FastAPI do not read the body as JSON, and you get a 422 that surprises you, since the text looks right.

### Exercise

Write a model for signing up to a reading club: `name`, `age` as a whole number, and `genres`, a list of texts that is empty if not sent. Unknown fields must be refused. Show which places are reported for `{"name": "Omar", "age": "old", "genre": "crime"}`.

### Solution

```python
from pydantic import BaseModel, ConfigDict, ValidationError


class SignUp(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str
    age: int
    genres: list[str] = []


try:
    SignUp.model_validate({"name": "Omar", "age": "old", "genre": "crime"})
except ValidationError as error:
    print([(e["loc"], e["type"]) for e in error.errors()])
```

Output:
```text
[(('age',), 'int_parsing'), (('genre',), 'extra_forbidden')]
```

The misspelled `genre` is reported because extra fields are forbidden. Without this setting, Omar would join with no genres and never know why.

### Key points

- A parameter whose type is a Pydantic model is read from the JSON body.
- All problems are reported in one 422 answer, each with its place, type and message.
- Pydantic converts when nothing is lost, unless the model is strict.
- Unknown fields are ignored by default, and `extra="forbid"` refuses them.

### Questions

Question: A client sends an extra field that your model does not list. What happens by default?
Answer: It is ignored and the request succeeds. If you want an error, for example to catch spelling mistakes in optional fields, set `extra="forbid"` in the model's configuration.

Question: How does FastAPI decide whether a parameter comes from the path, the query string or the body?
Answer: If its name is in the path, it is a path parameter. If its type is a Pydantic model, it is the body. Other simple types are query parameters. Markers such as Query, Body and Header override this.

Question: What does the loc value `["body", "lines", 0, "quantity"]` tell the client?
Answer: The problem is in the request body, in the field lines, in its first item, in the field quantity. A front end can use it to show the message next to the right input.

Question: A client swears that its JSON is right, but gets 422 "Input should be a valid dictionary". What do you check first?
Answer: The Content-Type header. If it is missing or says text/plain, the body is not parsed as JSON and arrives as plain text. The client must send application/json.
