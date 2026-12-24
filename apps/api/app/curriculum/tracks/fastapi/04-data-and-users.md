---
title: Data, users and rights
level: intermediate
---

## Choosing def or async def
FastAPI accepts both `def` and `async def` endpoints, and both work in a quick test. Under load, the wrong choice can stop your whole service. So it is worth knowing what happens inside.

### One loop and a pool of threads

A worker process of your app has one **event loop**, which is one thread that runs many async functions in turns. A function runs until it reaches an `await` on something slow. There it steps aside, and the loop continues another request.

FastAPI treats the two kinds differently:

- `async def` endpoints run **on the event loop itself**.
- `def` endpoints run in a **thread pool**, a set of helper threads. The loop only waits for the result.

The same rule holds for dependencies.

```python
import threading

from fastapi import FastAPI
from fastapi.testclient import TestClient

app = FastAPI()
loop_threads = set()


@app.get("/a")
async def on_the_loop():
    loop_threads.add(threading.get_ident())
    return "async"


@app.get("/b")
def in_a_thread():
    return threading.get_ident() in loop_threads


with TestClient(app) as client:
    client.get("/a")
    print("def runs on the loop thread:", client.get("/b").json())
```

Output:
```text
def runs on the loop thread: False
```

### What a blocking call does

A **blocking** call waits without giving the thread back: `time.sleep`, `requests.get`, a normal database driver, reading a large file. In a pool thread this is fine, since only that thread waits. On the event loop, everything waits.

```python
import asyncio
import time


async def blocking(name):
    print(name, "starts")
    time.sleep(0.02)
    print(name, "ends")


async def friendly(name):
    print(name, "starts")
    await asyncio.sleep(0.02)
    print(name, "ends")


async def main():
    await asyncio.gather(blocking("request 1"), blocking("request 2"))
    print("---")
    await asyncio.gather(friendly("request 3"), friendly("request 4"))


asyncio.run(main())
```

Output:
```text
request 1 starts
request 1 ends
request 2 starts
request 2 ends
---
request 3 starts
request 4 starts
request 3 ends
request 4 ends
```

With the blocking version, request 2 cannot even start before request 1 has finished. Imagine a call of two seconds and fifty users: the last one waits a hundred seconds, and the health check fails, so the platform restarts your app. This bug is common because everything looks right while one person tests.

### The rule

| What the endpoint does | Write |
|---|---|
| uses async libraries and awaits them | `async def` |
| uses a normal library that blocks (`requests`, sync SQLAlchemy) | `def` |
| only small work in memory | either, `async def` saves the thread switch |
| both kinds | `async def`, and send the blocking part to a thread |
| heavy calculation | neither, use other processes |

If you are not sure, write `def`. It is safe, because a blocking call then hurts only one thread.

For the mixed case, move the blocking call out of the loop:

```python
from fastapi.concurrency import run_in_threadpool


@app.get("/report")
async def report():
    prices = await fetch_prices()
    pdf = await run_in_threadpool(render_pdf, prices)
    return {"bytes": len(pdf)}
```

The standard library has `asyncio.to_thread`, which does the same with another pool.

### The limits of the pool

By default the pool has 40 threads per process. If 40 `def` requests wait for a slow database, request 41 waits in line, even if it needs nothing slow. More threads are possible, but usually the limit elsewhere is lower, for example 15 database connections. The right repair is to make the slow part fast or to set a timeout on it.

Threads bring another duty. Two `def` endpoints can truly overlap, so a change to a shared dict or counter needs a lock. On the event loop, code between two `await` lines is never interrupted by another async function. After an `await`, however, the world may have changed.

### Heavy calculation

Resizing pictures in pure Python for a second blocks the loop in an `async def`. In a `def`, it runs in a thread, but in the usual build of Python the **global interpreter lock** lets only one thread run Python code at a time, so all requests become slow. Use a process pool or a separate worker. Libraries such as NumPy release the lock during much of their work, and there threads do help.

### Finding the bug

Set `asyncio.run(..., debug=True)` or the environment variable `PYTHONASYNCIODEBUG=1`. Python then logs every step that holds the loop longer than 100 milliseconds. In production, a second signal is a health check that is sometimes slow although it does nothing.

> `async def` does not make one request faster. It lets one process handle many requests that wait at the same time.

### Exercise

Which kind should each endpoint be? 1. It calls `requests.get` once. 2. It awaits two calls with an async HTTP client. 3. It returns a constant. 4. It awaits a database call and then runs a library function that blocks for 300 milliseconds.

### Solution

1. `def`, because `requests` blocks. 2. `async def`, and run both calls together with `asyncio.gather`. 3. Either one. `async def` avoids a thread and is slightly cheaper. 4. `async def` with `await run_in_threadpool(...)` around the blocking function. A plain call would stop every other request of this process for 300 milliseconds.

### Key points

- `async def` runs on the event loop, and `def` runs in a pool of threads.
- One blocking call in an `async def` stops all requests of that process.
- When in doubt, write `def`, or move the blocking part to a thread.
- Async helps with waiting, not with calculation.

### Questions

Question: Why can one blocking call in an async endpoint slow down unrelated requests?
Answer: All async endpoints of a process share one event loop thread. While a call blocks this thread, nothing else in the process can continue. Use an async library, a plain def endpoint, or run_in_threadpool.

Question: Is a def endpoint in FastAPI slower than an async one?
Answer: There is a small cost for the switch to a thread, which hardly matters next to a database call. The real difference is capacity: the pool has a limited number of threads, while one loop can hold thousands of waiting requests.

Question: An endpoint resizes images in pure Python and is slow under load. Will async def help?
Answer: No, it makes things worse, since the calculation blocks the event loop for all. Threads do not help much either, because of the global interpreter lock. Use a process pool or a separate worker service.

Question: The app is fast in tests, but under load even the health check times out. What do you suspect?
Answer: A blocking call in an async endpoint or dependency, such as requests or a sync database driver. Turn on the asyncio debug mode to see which step holds the loop, then make it async or move it to a thread.

## A database with SQLAlchemy sessions
FastAPI has no database layer of its own. The usual partner is **SQLAlchemy**, a library that maps Python classes to tables. This is called an **ORM**, an object relational mapper. This lesson shows how the two fit together. SQL itself has its own course.

### The parts

- The **engine** knows the database address and holds a **connection pool**, a set of open connections that are reused. Make one per process.
- A **session** is a conversation with the database for one piece of work. It collects changes and sends them in a transaction. Make one per request.
- A **mapped class** describes a table.

```python
from sqlalchemy import String, create_engine
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, sessionmaker

engine = create_engine("postgresql+psycopg://shop@localhost/shop")
SessionLocal = sessionmaker(engine, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


class Book(Base):
    __tablename__ = "books"

    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str] = mapped_column(String(200))
    isbn: Mapped[str] = mapped_column(String(13), unique=True)
    stock: Mapped[int] = mapped_column(default=0)
```

`Mapped[int]` gives the type for Python and for the column. `Mapped[str | None]` makes a column that may be NULL. `expire_on_commit=False` keeps the values readable after a commit. Otherwise SQLAlchemy loads them again at the next use.

### A session per request

```python
def get_session():
    with SessionLocal() as session:
        yield session


SessionDep = Annotated[Session, Depends(get_session)]
```

`with` closes the session at the end and rolls back what was not committed. Never share one session between requests. It is not safe for threads, and one user's half finished changes would appear in the work of another.

### Create and read

First the session alone, in a complete program with SQLite in memory:

```python
from sqlalchemy import create_engine, select
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column


class Base(DeclarativeBase):
    pass


class Book(Base):
    __tablename__ = "books"
    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str]
    stock: Mapped[int] = mapped_column(default=0)


engine = create_engine("sqlite://")
Base.metadata.create_all(engine)

with Session(engine) as session:
    tides = Book(title="Tides", stock=2)
    session.add_all([tides, Book(title="Dunes")])
    session.commit()
    print("new id:", tides.id)

with Session(engine) as session:
    print(session.get(Book, 1).title, session.get(Book, 9))
    query = select(Book).where(Book.title.startswith("D")).order_by(Book.title)
    print([(book.id, book.stock) for book in session.scalars(query)])
```

Output:
```text
new id: 1
Tides None
[(2, 0)]
```

- `session.add` and `add_all` mark objects as new. `commit` sends the INSERT and ends the transaction. After it, `tides.id` has the value that the database gave.
- `session.get(Book, 5)` loads by primary key and gives `None` if there is no row.
- `select(...)` builds a query, and `session.scalars(query).all()` runs it and gives a list of objects.
- Values are sent apart from the SQL text, so there is no **SQL injection**. Never build SQL with an f-string.

In an endpoint, the same calls look like this:

```python
@app.post("/books", status_code=201, response_model=BookOut)
def create_book(data: BookIn, session: SessionDep):
    book = Book(**data.model_dump())
    session.add(book)
    session.commit()
    return book


@app.get("/books/{book_id}", response_model=BookOut)
def read_book(book_id: int, session: SessionDep):
    book = session.get(Book, book_id)
    if book is None:
        raise HTTPException(404, "Book not found")
    return book
```

The `BookOut` model reads the attributes of the database object, and nothing else leaves the server. For tests with SQLite in memory, add `poolclass=StaticPool` and `connect_args={"check_same_thread": False}` to the engine, since such a database lives in one connection and FastAPI uses several threads.

### Changing a row

```python
@app.patch("/books/{book_id}", response_model=BookOut)
def change_book(book_id: int, data: BookChange, session: SessionDep):
    book = session.get(Book, book_id)
    if book is None:
        raise HTTPException(404, "Book not found")
    for name, value in data.model_dump(exclude_unset=True).items():
        setattr(book, name, value)
    session.commit()
    return book
```

You change the object, and the session notices. At the commit it writes only the columns that differ. `exclude_unset=True` leaves the fields alone that the client did not send.

### Two traps

**Uniqueness.** "First look whether the ISBN exists, then insert" fails when two requests do it at the same moment. Let the database decide with a unique constraint, and catch its error:

```python
from sqlalchemy.exc import IntegrityError

try:
    session.commit()
except IntegrityError:
    session.rollback()
    raise HTTPException(409, "This ISBN is already in the catalog") from None
```

**Lost updates.** `book.stock -= 1` reads a number, subtracts in Python and writes the result. Two requests at once both read 1 and both sell the last copy. Let the database calculate and check in one statement:

```python
from sqlalchemy import update

sale = (
    update(Book)
    .where(Book.id == book_id, Book.stock > 0)
    .values(stock=Book.stock - 1)
)
if session.execute(sale).rowcount == 0:
    raise HTTPException(409, "Sold out")
session.commit()
```

### Exercise

Two requests set the title of the same new book at the same time, and both check first that the title is free. Describe what can go wrong and how you guard against it. Which status does the loser get?

### Solution

Both run the check before either has committed, so both see a free title and both insert. The check in Python can never close this gap. Add `unique=True` to the column. Then the second commit raises `IntegrityError`, you roll back, and the client gets 409 Conflict. The check beforehand may stay as a friendly early message, but the constraint is what protects the data.

### Key points

- One engine per process, and one session per request.
- `commit` ends the transaction, and leaving the `with` block rolls back what was not committed.
- Return database objects through a response model, never directly without one.
- Protect uniqueness with a constraint, and change counters in one SQL statement.

### Questions

Question: What is the difference between an engine and a session?
Answer: The engine holds the address of the database and a pool of connections, and lives as long as the process. A session is a short unit of work: it borrows a connection, tracks changed objects and runs one transaction. You make one per request.

Question: Why is checking for a duplicate before the insert not enough?
Answer: Another request can insert the same value between the check and the insert. Only a unique constraint in the database is safe. Catch the IntegrityError, roll back and answer 409.

Question: What happens to changes if an endpoint raises before commit?
Answer: The session is closed when the with block ends, which rolls back the open transaction. Nothing is saved.

Question: Two buyers got the last copy of a book. The code reads the stock, checks it and subtracts one. How do you repair it?
Answer: Use one UPDATE with the condition stock > 0 and the calculation in SQL, and look at the number of changed rows. Or lock the row with SELECT FOR UPDATE before you read it. Then the second request sees the new value.

## Relations, paging and migrations
A real schema has related tables, lists that grow and columns that change over time. Each has a trap that shows itself only with real data.

### Relations and the N+1 problem

```python
class Author(Base):
    __tablename__ = "authors"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str]
    books: Mapped[list["Book"]] = relationship(back_populates="author")


class Book(Base):
    __tablename__ = "books"
    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str]
    author_id: Mapped[int] = mapped_column(ForeignKey("authors.id"), index=True)
    author: Mapped[Author] = relationship(back_populates="books")
```

The **foreign key** is the column. `relationship` is the convenience on top: `book.author` gives an `Author` object. By default SQLAlchemy loads it at the moment you touch it. This is **lazy loading**, and in a loop it is a trap.

```python
from sqlalchemy import ForeignKey, create_engine, event, select
from sqlalchemy.orm import (
    DeclarativeBase, Mapped, Session, joinedload, mapped_column, relationship,
)


class Base(DeclarativeBase):
    pass


class Author(Base):
    __tablename__ = "authors"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str]


class Book(Base):
    __tablename__ = "books"
    id: Mapped[int] = mapped_column(primary_key=True)
    author_id: Mapped[int] = mapped_column(ForeignKey("authors.id"))
    author: Mapped[Author] = relationship()


engine = create_engine("sqlite://")
Base.metadata.create_all(engine)
with Session(engine) as session:
    session.add_all(Book(author=Author(name=f"A{n}")) for n in range(5))
    session.commit()

count = 0


@event.listens_for(engine, "before_cursor_execute")
def counter(*args):
    global count
    count += 1


for options in ([], [joinedload(Book.author)]):
    count = 0
    with Session(engine) as session:
        books = session.scalars(select(Book).options(*options)).all()
        names = [book.author.name for book in books]
    print(len(names), "books,", count, "queries")
```

Output:
```text
5 books, 6 queries
5 books, 1 queries
```

One query for the list plus one for each row: this is the **N+1 problem**. With 5 rows nobody notices. With 100 rows and a database on another machine, the page takes a second. With FastAPI it hides well, because the response model touches `book.author` while it builds the JSON, and no loop is visible in your code.

| Loading option | How | Good for |
|---|---|---|
| `joinedload` | one query with a JOIN | one related object, such as the author |
| `selectinload` | a second query with `WHERE id IN (...)` | lists, such as the books of authors |
| `raiseload` | raises when code loads lazily | finding the problem in tests |

A `joinedload` on a list repeats the parent row for each child, and two such lists multiply. Use `selectinload` there.

### Paging

Never return a whole table. The simple form uses `limit` and `offset`:

```python
@app.get("/books", response_model=Page[BookOut])
def list_books(session: SessionDep, paging: Paging):
    offset, limit = paging
    total = session.scalar(select(func.count()).select_from(Book))
    query = select(Book).order_by(Book.title, Book.id).offset(offset).limit(limit)
    return {"items": session.scalars(query).all(), "total": total}
```

`Page` is a generic Pydantic model, which you write once and use for every list:

```python
from pydantic import BaseModel


class Page[T](BaseModel):
    items: list[T]
    total: int


print(Page[int](items=["1", 2], total=2))
```

Output:
```text
items=[1, 2] total=2
```

Always sort, and end the order with a unique column. Without it, two books with the same title may swap places between two pages, so a client sees one twice and misses the other.

Offsets get slow for far pages, since the database reads and drops all rows before. They also shift when rows are added. For long feeds use a **cursor**: the client sends the last id that it has seen, and the query asks `WHERE id < :last ORDER BY id DESC LIMIT 50`. With an index this stays fast at any depth. The price is that a user cannot jump to page 200.

### Migrations with Alembic

`Base.metadata.create_all(engine)` makes tables that do not exist. It never changes an existing one. As soon as real data exists, you need **migrations**: small files with numbered steps, stored in Git, that bring any database to the present form. For SQLAlchemy, the tool is Alembic.

```bash
alembic init migrations
alembic revision --autogenerate -m "add subtitle to books"
alembic upgrade head
```

`init` creates the folder once. In `migrations/env.py`, set `target_metadata = Base.metadata` and import all your models, or Alembic thinks that the tables should go away. The second command compares the models with the database and writes a file like this:

```python
def upgrade() -> None:
    op.add_column("books", sa.Column("subtitle", sa.String(200), nullable=True))


def downgrade() -> None:
    op.drop_column("books", "subtitle")
```

**Read the file before you use it.** Autogenerate cannot see that a column was renamed. It writes a drop and an add, and the data is gone. Change it to `op.alter_column(..., new_column_name=...)`.

Rules for a live system:

- Run `alembic upgrade head` once per deployment, before the new code starts. Do not run it at the start of every worker, or several run it at the same time.
- During a deployment, old and new code use the same database. So first add, then change the code, and remove the old column in a later release.
- A new required column needs a default for existing rows, or it must be nullable first.
- Do not edit a migration that others have already run. Add another.

### Exercise

A list of 50 orders shows the customer's name and the titles of all lines of each order. An order has one customer and many lines, and each line has one book. Which loading options do you choose, and how many queries run?

### Solution

```python
query = select(Order).options(
    joinedload(Order.customer),
    selectinload(Order.lines).joinedload(Line.book),
)
```

Two queries run. The first loads 50 orders joined with their customers. The second loads all lines of these orders with their books. Without options it would be 1 for the orders, up to 50 for customers, 50 for lines, and one for each book.

### Key points

- Lazy loading in a list causes N+1 queries, often hidden in the response model.
- Use `joinedload` for one related object and `selectinload` for lists.
- Every paged query needs an order that ends with a unique column.
- `create_all` never changes a table. Migrations do, and you must read what autogenerate wrote.

### Questions

Question: What is the N+1 problem, and how do you notice it?
Answer: One query loads N rows, and then each row causes one more query for a related object. You notice it when the number of queries grows with the number of rows, by logging SQL, counting queries in a test or using raiseload. Loading options such as selectinload fix it.

Question: When do you use selectinload instead of joinedload?
Answer: For relations to many objects. A join repeats the parent row for each child, and several joined lists multiply the rows. selectinload runs one extra query for all children. For a single related object, a join is fine.

Question: What is dangerous about autogenerated migrations?
Answer: The tool compares only the present state with the models. A renamed column looks like one removed and one added column, so the data would be lost. It also misses some changes, such as certain constraints. Always read and test the file.

Question: How do you add a required column to a large table without downtime?
Answer: Add it as nullable or with a default, deploy code that fills it, fill old rows in small batches, and then set it to NOT NULL. Old and new code can both work at every step.

## Passwords, login and tokens
To know who is calling, the server needs proof. This lesson builds a login in three steps: store passwords safely, exchange a password for a token, and check the token on each request.

### Storing passwords

Never store the password itself. If the database leaks, all accounts here and on other sites are open. Store a **hash**, the result of a one-way function: easy to compute, not possible to reverse. At login you hash the given password and compare.

A normal hash such as SHA-256 is wrong here, because it is too fast. An attacker with a graphics card tries billions of guesses per second. Password functions are slow and need much memory on purpose. Each password also gets its own random **salt**, so that equal passwords have different hashes and tables made in advance are useless.

```python
import hashlib
import hmac
import secrets


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    key = hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1)
    return f"{salt.hex()}${key.hex()}"


def check_password(password: str, stored: str) -> bool:
    salt, key = (bytes.fromhex(part) for part in stored.split("$"))
    again = hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1)
    return hmac.compare_digest(again, key)


stored = hash_password("correct horse")
print(check_password("correct horse", stored), check_password("wrong", stored))
print(stored == hash_password("correct horse"))
```

Output:
```text
True False
False
```

`hmac.compare_digest` takes the same time wherever the first difference is, so an attacker learns nothing from the timing. The code shows the idea. In a project, use a library with the **Argon2** function, for example `pwdlib` with `PasswordHash.recommended()`. It also stores the settings next to the hash, so you can make them stronger later.

### What a token is

Sending the password with each request is a bad idea. After the login the client gets a **token**. There are two kinds.

- A **random token**, stored in your database or cache. The server looks it up on each request. You can delete it at any time.
- A **signed token**, usually a **JWT** (JSON Web Token). It holds the user id and the end time, plus a signature. The server checks the signature and needs no lookup.

A JWT has three parts, joined with dots: header, payload and signature. Look inside:

```python
import base64
import hashlib
import hmac
import json


def pack(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def sign(text: str, secret: bytes) -> str:
    return pack(hmac.new(secret, text.encode(), hashlib.sha256).digest())


secret = b"only-the-server-knows-this-value"
header = pack(json.dumps({"alg": "HS256", "typ": "JWT"}).encode())
payload = pack(json.dumps({"sub": "7", "exp": 1900000000}).encode())
token = f"{header}.{payload}.{sign(f'{header}.{payload}', secret)}"

print(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))
fake = pack(json.dumps({"sub": "1", "exp": 1900000000}).encode())
print(sign(f"{header}.{fake}", secret) == token.split(".")[2])
```

Output:
```text
b'{"sub": "7", "exp": 1900000000}'
False
```

The payload is only encoded, **not encrypted**. Everybody can read it, so never put private data there. But nobody can change it without the secret, because the signature would no longer fit.

### Login and check

With the package `PyJWT` the pieces become an API. The class `OAuth2PasswordBearer` reads the header `Authorization: Bearer <token>`, and it puts a login button on the docs page.

```python
import jwt
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm

bearer = OAuth2PasswordBearer(tokenUrl="/login")


@app.post("/login")
def login(
    form: Annotated[OAuth2PasswordRequestForm, Depends()], session: SessionDep
):
    user = session.scalar(select(User).where(User.email == form.username.lower()))
    stored = user.password_hash if user else DUMMY_HASH
    if not check_password(form.password, stored) or user is None:
        raise HTTPException(401, "Wrong email or password")
    end = datetime.now(UTC) + timedelta(minutes=15)
    token = jwt.encode({"sub": str(user.id), "exp": end}, SECRET, algorithm="HS256")
    return {"access_token": token, "token_type": "bearer"}


def current_user(
    token: Annotated[str, Depends(bearer)], session: SessionDep
) -> User:
    try:
        claims = jwt.decode(token, SECRET, algorithms=["HS256"])
    except jwt.InvalidTokenError:
        raise HTTPException(
            401, "Please sign in", headers={"WWW-Authenticate": "Bearer"}
        ) from None
    user = session.get(User, int(claims["sub"]))
    if user is None or not user.active:
        raise HTTPException(401, "Please sign in")
    return user
```

Some lines deserve attention.

- The login uses a form, not JSON, with a field named `username`, because the OAuth2 standard says so. An email address fits in it.
- The message is the same for an unknown email and a wrong password. When the user does not exist, the code still checks against `DUMMY_HASH`, any valid hash, so that both cases take equally long. Otherwise an attacker can find out who has an account.
- `algorithms=["HS256"]` is a fixed list. Never take the algorithm from the token, since a forged token could then choose a weaker one.
- `jwt.decode` checks the signature and `exp`.

### Which token should you choose?

A signed token cannot be taken back before it ends. If someone steals it or you block the user, it still works, unless you look up something on each request, as `current_user` does here. That is why access tokens live for minutes. A longer lived **refresh token**, stored in the database, gets a new one, and it can be deleted.

For a normal website with its own API, a random session id in a cookie with `HttpOnly`, `Secure` and `SameSite` is simpler and easier to end. JWTs pay off when several services must check a user without one common store.

In a browser, do not keep tokens in `localStorage`. Any script that gets into your page can read them.

> Do you want to build the login yourself? Password reset, email checks and a second factor belong to it as well. Many teams use an identity service and only check its tokens.

### Exercise

A colleague's token has the payload `{"sub": "7", "role": "clerk", "card": "4000-0000"}` and is valid for 30 days. Name three problems.

### Solution

The card number is readable by anyone who sees the token, since the payload is not encrypted. Thirty days is very long for something that cannot be taken back. The role is frozen in the token, so a clerk who loses the role keeps it for up to 30 days. Better: only the user id, 15 minutes, a refresh token in the database, and the role read from the database on each request.

### Key points

- Store passwords only as salted hashes from a slow function such as Argon2 or scrypt.
- A JWT is signed, not encrypted: readable by all, changeable by none without the key.
- Signed tokens cannot be taken back, so keep them short and use a stored refresh token.
- Give the same answer for an unknown user and a wrong password.

### Questions

Question: Why is SHA-256 not suitable for passwords?
Answer: It is made to be fast, so an attacker with a leaked database can try billions of guesses per second. Argon2, scrypt or bcrypt are slow on purpose and use a salt per password, which makes guessing expensive.

Question: Can the user read or change the content of a JWT?
Answer: Reading is easy, because it is only base64 text. Changing it is pointless, since the signature would not match without the secret key. So put no private data in it, and always check the signature with a fixed algorithm.

Question: How do you log a user out when you use JWTs?
Answer: The token itself stays valid until it ends. Use short lifetimes and delete the refresh token, so no new one can be made. If it must end at once, keep a list of blocked token ids or a version number per user and check it on each request, which costs a lookup.

Question: When would you prefer a session cookie over a JWT?
Answer: For a website whose pages and API belong together. The session id is random, the state is on the server and can be deleted at once, and an HttpOnly cookie is hidden from scripts. You then need protection against cross-site requests, such as SameSite and a CSRF token.

## Roles, ownership and common security holes
**Authentication** answers who you are. **Authorization** answers what you may do. The second causes more leaks in real APIs, because each endpoint has its own rule, and a missing check does not look like an error.

### Check the object, not only the user

```python
from typing import Annotated

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.testclient import TestClient

app = FastAPI()
orders = {1: {"owner": "mina", "total": 30}, 2: {"owner": "omar", "total": 12}}


def current_user(x_user: Annotated[str, Header()]) -> str:
    return x_user  # stands for a real token check


User = Annotated[str, Depends(current_user)]


@app.get("/unsafe/orders/{order_id}")
def unsafe(order_id: int, user: User):
    return orders[order_id]


def own_order(order_id: int, user: User) -> dict:
    order = orders.get(order_id)
    if order is None or order["owner"] != user:
        raise HTTPException(404, "Order not found")
    return order


@app.get("/orders/{order_id}")
def read_order(order: Annotated[dict, Depends(own_order)]):
    return order


client = TestClient(app, headers={"X-User": "omar"})
print(client.get("/unsafe/orders/1").json())
print(client.get("/orders/1").status_code, client.get("/orders/2").status_code)
```

Output:
```text
{'owner': 'mina', 'total': 30}
404 200
```

Omar is signed in, and in the unsafe version he reads Mina's order by changing a number. This hole is called **broken object level authorization**, and it is one of the most frequent in APIs. The dependency `own_order` loads the object and checks it. All endpoints for one order use it, also those that change or delete.

The answer is 404 and not 403, so that Omar does not even learn that order 1 exists. With a database, put the owner into the query: `select(Order).where(Order.id == order_id, Order.owner_id == user.id)`. A row of someone else is then never loaded.

Random ids such as UUIDs make guessing harder, but they are no replacement for the check. Ids leak through links and logs.

### Roles and scopes

For rights that do not depend on the object, use a role:

```python
def require(role: str):
    def check(user: CurrentUser) -> User:
        if role not in user.roles:
            raise HTTPException(403, "Not allowed")
        return user

    return check


@router.delete("/{book_id}", dependencies=[Depends(require("manager"))])
def delete_book(book_id: int, session: SessionDep): ...
```

**Scopes** are rights of a token, not of a person, such as `books:read`. A user gives a program a token that can only read. FastAPI supports them with `Security(current_user, scopes=["books:read"])` and a parameter `SecurityScopes` in the dependency, which lists what the endpoint wants. Use them if other programs act for your users.

### Do not let the client set everything

```python
@router.patch("/me")
def change_me(data: dict, user: CurrentUser, session: SessionDep):
    for name, value in data.items():
        setattr(user, name, value)
```

A client that sends `{"roles": ["manager"]}` makes itself a manager. This is **mass assignment**. The cure is an input model that contains only the fields which this caller may change. The same model for users and admins is a warning sign.

### Other points for every API

| Risk | What to do |
|---|---|
| SQL injection | use the ORM or bound parameters, never f-strings in SQL |
| guessing passwords | limit login attempts per account and address |
| huge requests | set `max_length`, upper limits for `limit`, a maximal body size |
| your server calls an address from the user | allow only known hosts, refuse internal addresses |
| cross-site requests with cookies | `SameSite`, a CSRF token, correct CORS |
| secrets in the code | read them from the environment or a secret store |
| old packages with known holes | scan dependencies in the build |
| data in logs | never log passwords, tokens or full bodies |

The fourth row is **server-side request forgery**. An endpoint that loads a picture from a given URL could be told to load the internal address of your cloud's metadata service, which may hand out keys. Check the host after resolving the name, and do not follow redirects blindly.

FastAPI's validation helps with many of these, but it knows nothing of your rules. It cannot tell that order 1 is not Omar's.

### Test the refusals

For each endpoint, write a test for the wrong caller as well: without a token (401), with another user's object (404), with a lower role (403). A small loop over all routes that calls each without a token finds the endpoint that somebody forgot.

### Exercise

`GET /teams/{team_id}/invoices/{invoice_id}` checks that the user is a member of the team, and then loads the invoice with `session.get(Invoice, invoice_id)`. Is this safe?

### Solution

No. The user can take a team of their own and the id of an invoice that belongs to another team, for example `/teams/5/invoices/900`. The check of the team passes, and the foreign invoice is returned. The query must connect the two: `where(Invoice.id == invoice_id, Invoice.team_id == team_id)`. Whenever a path has several ids, check that they belong together.

### Key points

- Being signed in is not the same as being allowed.
- Check every object against the caller, best inside the query, and answer 404 for foreign ones.
- Input models list only the fields that this caller may set.
- Test the refusals: no token, wrong owner, wrong role.

### Questions

Question: An endpoint requires a login and loads an invoice by the id in the path. What is missing?
Answer: The check that the invoice belongs to the caller. Otherwise any signed-in user can read all invoices by changing the number. Filter the query by the owner, and answer 404 when nothing is found.

Question: Why might you answer 404 instead of 403 for another user's order?
Answer: 403 confirms that the order exists. 404 gives nothing away, and for the caller the effect is the same.

Question: What is mass assignment, and how do Pydantic models prevent it?
Answer: The server copies every field from the request to the stored object, so a client can set fields such as role or price. An input model lists only the allowed fields. Everything else is dropped or refused before your code runs.

Question: What is the difference between a role and a scope?
Answer: A role belongs to a user and says what this person may do. A scope belongs to a token and limits what a program may do on behalf of the user. The effective right is the smaller of both.
