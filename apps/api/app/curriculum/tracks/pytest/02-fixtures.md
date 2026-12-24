---
title: Fixtures
level: intermediate
---

## Fixtures for setup and cleanup
Many tests need something before they can begin: a database with a table, a logged in user, a file. If each test prepares it by itself, half of the file is preparation. And if a test fails in the middle, its cleanup never runs. A **fixture** is a function that prepares one thing and, if needed, removes it again.

### Asking for a fixture

```python
# test_loans.py
import sqlite3

import pytest


@pytest.fixture
def db():
    connection = sqlite3.connect(":memory:")
    connection.execute("CREATE TABLE loan (book TEXT, days INTEGER)")
    yield connection
    connection.close()


def test_new_table_is_empty(db):
    assert db.execute("SELECT COUNT(*) FROM loan").fetchone() == (0,)


def test_insert(db):
    db.execute("INSERT INTO loan VALUES ('Atlas', 14)")
    assert db.execute("SELECT book FROM loan").fetchall() == [("Atlas",)]
```

A test asks for a fixture by using its **name as a parameter**. You never call the fixture yourself. pytest sees the parameter `db`, looks for a fixture with this name, runs it until `yield`, and passes the value to the test. After the test, pytest continues after `yield`. That part runs whether the test passed or failed.

Both tests get their **own** connection, because the default is one run of the fixture for each test. The second test cannot disturb the first one, in whatever order they run.

If there is nothing to clean up, use `return` instead of `yield`.

### Fixtures that use fixtures

A fixture can ask for another one in the same way. So you build from small parts:

```python
# test_borrow.py
import pytest


@pytest.fixture
def library():
    return {"Atlas": None, "Birds": None}


@pytest.fixture
def library_with_loan(library):
    library["Atlas"] = "Ana"
    return library


def test_borrowed_book_has_a_reader(library_with_loan):
    assert library_with_loan["Atlas"] == "Ana"


def test_same_object_inside_one_test(library, library_with_loan):
    assert library is library_with_loan
```

The second test shows an important rule. Within one test, a fixture runs only **once**, and everybody who asks for it gets the same object. So `library` in this test already contains the loan.

pytest works out the order from the parameters. It creates what is needed first, and cleans up in the reverse order. You can see this with `--setup-show`:

```text
        SETUP    F library
        SETUP    F library_with_loan (fixtures used: library)
        test_borrow.py::test_borrowed_book_has_a_reader (...) .
        TEARDOWN F library_with_loan
        TEARDOWN F library
```

`F` stands for function, the default lifetime.

### When the setup fails

If a fixture raises an error before `yield`, the test does not run and is reported as an **error** (`E`), not as a failure. The part after `yield` of this fixture does not run either. So this is dangerous:

```python
@pytest.fixture
def system():
    server = start_server()
    user = create_user(server)  # if this fails, the server keeps running
    yield user
    server.stop()
```

Use one fixture for each thing that must be cleaned up. If `create_user` fails in its own fixture, the fixture `server` was completed, and its cleanup runs.

If a name is misspelled, you see `fixture 'lbirary' not found` and a list of all available fixtures.

### Fixtures that only have an effect

Sometimes a test needs the effect but no value, for example an empty folder as the current one. Then name the fixture in a decorator, so that nobody wonders about an unused parameter:

```python
# test_effect.py
import os
from pathlib import Path

import pytest


@pytest.fixture
def in_empty_folder(tmp_path):
    before = os.getcwd()
    os.chdir(tmp_path)
    yield
    os.chdir(before)


@pytest.mark.usefixtures("in_empty_folder")
def test_folder_is_empty():
    assert list(Path(".").iterdir()) == []
```

`tmp_path` is a fixture of pytest itself. It gives every test a new empty folder.

### Exercise

Three tests need a text file `notes.txt` with two lines. Write a fixture `notes` that creates it in `tmp_path` and gives its path to the test. Add a test that counts the lines, and one that adds a line and counts three.

### Solution

```python
# test_notes.py
import pytest


@pytest.fixture
def notes(tmp_path):
    path = tmp_path / "notes.txt"
    path.write_text("one\ntwo\n")
    return path


def test_two_lines(notes):
    assert len(notes.read_text().splitlines()) == 2


def test_append(notes):
    with notes.open("a") as file:
        file.write("three\n")
    assert len(notes.read_text().splitlines()) == 3
```

Both pass in any order, because each test has its own folder. There is no cleanup, since pytest itself removes old temporary folders.

### Key points

- A test asks for a fixture by its name as a parameter.
- Code before `yield` is setup, and code after it is cleanup, which also runs when the test fails.
- By default each test gets a new object, and inside one test everyone shares the same one.
- One fixture should prepare one thing, or a failed setup leaves something behind.

### Questions

Question: What is a pytest fixture?
Answer: A function that prepares something a test needs, such as a database connection, and cleans it up afterward. The test asks for it by naming it as a parameter, and pytest runs it and passes the value. Fixtures can use other fixtures, so setup is built from small parts.

Question: What is the difference between return and yield in a fixture?
Answer: With return the fixture only supplies a value. With yield the code after it runs when the test has finished, also after a failure, so it is the place for cleanup. If an error happens before yield, the part after it does not run.

Question: Why is a fixture better than a setup method in a base class?
Answer: Each test names exactly what it needs, so nothing is prepared in vain and a reader sees the dependencies. Fixtures can be combined freely, have their own lifetime and can be shared through conftest.py. With base classes, everything for all tests collects in one setup method.

Question: A fixture creates a server and then a user. Creating the user fails, and the server keeps running. How do you fix that?
Answer: I split it into two fixtures, one for the server and one for the user that asks for the server. If the user fixture fails, the server fixture has already reached its yield, so its cleanup runs.

## Scopes and conftest.py
Starting a database takes three seconds. With 200 tests and a new database for each, you wait ten minutes. The other extreme is one shared database for all, and then test 57 fails because test 12 left a row. **Scopes** let you choose how long a fixture lives, and with a good combination you get both speed and isolation.

### The scopes

| Scope | Created once for each |
|---|---|
| `function` | test, which is the default |
| `class` | test class |
| `module` | test file |
| `package` | folder with tests |
| `session` | whole run |

```python
# test_scope.py
import pytest

created = []


@pytest.fixture(scope="module")
def server():
    created.append("server")
    return {"items": []}


@pytest.fixture
def clean_server(server):
    server["items"].clear()
    return server


def test_add(clean_server):
    clean_server["items"].append("pen")
    assert clean_server["items"] == ["pen"]


def test_starts_empty(clean_server):
    assert clean_server["items"] == []


def test_only_one_server():
    assert created == ["server"]
```

This is the pattern to remember: a **wide** fixture for the slow thing, and a **narrow** fixture on top that brings it into a clean state for every test. With a real database the wide fixture starts the server and creates the tables. The narrow one begins a transaction and rolls it back.

### The scope rule

A fixture may use only fixtures with the same or a **wider** scope. If a session fixture asks for `tmp_path`, which lives for one test, you get this:

```text
ScopeMismatch: You tried to access the function scoped fixture tmp_path with a
session scoped request object.
```

The reason is simple: the narrow fixture is gone after the first test, while the wide one would still use it. For files that live for the whole session, ask for `tmp_path_factory` and call `tmp_path_factory.mktemp("data")`.

A shared object is safe only if tests do not change it, or if something resets it. When one test needs its own special version of a shared object, give it a function fixture.

### Sharing with conftest.py

A fixture in a test file is visible only there. To share it, put it into a file with the fixed name `conftest.py`:

```text
tests/
  conftest.py          db, user
  test_users.py
  api/
    conftest.py        client
    test_orders.py     sees client, db and user
```

pytest loads these files by itself. Never import from them. A test sees the fixtures of its own folder and of all folders **above** it. If the same name exists twice, the nearest one wins. So `api/conftest.py` can replace `user` for its tests and may even use the outer one:

```python
@pytest.fixture
def user(user):
    return {**user, "role": "admin"}
```

In a large project, many fixtures in many files make it hard to see where something comes from. Three habits help. Keep a fixture as near to its users as possible. Give it a name that says what it is, such as `paid_order`, not `data2`. And use the commands that show the truth: `pytest --fixtures-per-test` lists the fixtures of each test with their file, and `pytest --setup-plan` shows the order without running anything.

### Autouse

`@pytest.fixture(autouse=True)` runs for every test that can see it, without being asked. It is good for guards, for example a fixture that blocks real network calls or resets a global cache. Use it rarely. Someone who reads the test does not see that something happens around it.

```python
# test_guard.py
import socket

import pytest


@pytest.fixture(autouse=True)
def no_network(monkeypatch):
    def refuse(*args, **kwargs):
        raise RuntimeError("tests must not use the network")

    monkeypatch.setattr(socket.socket, "connect", refuse)


def test_network_is_blocked():
    with pytest.raises(RuntimeError, match="network"):
        socket.create_connection(("192.0.2.1", 80))
```

### Exercise

A suite has a session fixture `catalog` that loads 5000 products, which takes four seconds. One test sets the price of a product to 0 to check a warning. Since then, another test fails, but only in the full run. Explain it and suggest a repair that keeps the speed.

### Solution

Both tests get the same object, and the changed price stays. The test alone is green because then nobody has changed anything. Do not lower the scope for everyone, as this costs four seconds for each test. Give the changing test its own copy:

```python
@pytest.fixture
def own_catalog(catalog):
    return copy.deepcopy(catalog)
```

Better still, that test does not need 5000 products. It can build a catalog with one product. In addition, make the shared data unchangeable if possible, for example with frozen dataclasses and tuples, so that such a mistake fails at once.

### Key points

- Use a wide scope for slow setup and a narrow fixture on top for a clean state.
- A fixture may use only fixtures with the same or a wider scope.
- `conftest.py` shares fixtures with all tests in its folder and below, without an import.
- The nearest fixture with a name wins, so a folder can replace one from above.
- `autouse` hides what happens, so keep it for guards.

### Questions

Question: When is a session scoped fixture useful, and what is the danger?
Answer: It suits things that are slow to create, such as a database server, because they are made once for the whole run. The danger is that all tests share it, so a change made by one test can break another. I add a function scoped fixture that resets the state, for example with a rollback.

Question: Why may a session scoped fixture not use a function scoped one?
Answer: The function scoped fixture is cleaned up after each test, while the session fixture lives until the end. It would hold something that no longer exists. pytest therefore reports a ScopeMismatch error.

Question: What is conftest.py for?
Answer: It holds fixtures and hooks for all tests in its folder and the folders below. pytest finds it by its name, so nothing is imported. Several such files can exist, and a nearer one can override a fixture from above.

Question: Why should you be careful with autouse fixtures?
Answer: They run for tests that never mention them, so a reader cannot see why something happens, and they cost time for every test. I use them for guards such as blocking network access, and otherwise let each test ask for what it needs.

## Factories, parameters and dynamic fixtures
Simple fixtures return one fixed object. In a growing suite you soon want more: orders with small differences, the same tests against two databases, or a fixture that a test can configure. pytest has a tool for each.

### A factory as a fixture

A fixture `paid_order`, another `unpaid_order`, a third `old_unpaid_order_with_two_lines`: this way leads to fifty fixtures. Return a **function** instead, and let the test say what it needs.

```python
# test_orders.py
import pytest


@pytest.fixture
def make_order():
    created = []

    def build(total=100, status="new"):
        order = {"id": len(created) + 1, "total": total, "status": status}
        created.append(order)
        return order

    yield build
    created.clear()


def ready_to_ship(orders):
    return [order["id"] for order in orders if order["status"] == "paid"]


def test_only_paid_orders_ship(make_order):
    orders = [make_order(), make_order(status="paid"), make_order(total=0)]
    assert ready_to_ship(orders) == [2]
```

The fixture remembers what it created. With a real database, the part after `yield` would delete exactly these rows. A plain helper function would do if there were nothing to clean up and no other fixture were needed.

### A fixture with parameters

If a fixture has `params`, every test that uses it runs once for each value. This is the way to run the same tests against several implementations:

```python
# test_stores.py
import json

import pytest


class MemoryStore:
    def __init__(self):
        self.data = {}

    def save(self, key, value):
        self.data[key] = value

    def load(self, key):
        return self.data.get(key)


class FileStore:
    def __init__(self, path):
        self.path = path
        path.write_text("{}")

    def save(self, key, value):
        data = json.loads(self.path.read_text())
        self.path.write_text(json.dumps({**data, key: value}))

    def load(self, key):
        return json.loads(self.path.read_text()).get(key)


@pytest.fixture(params=["memory", "file"])
def store(request, tmp_path):
    if request.param == "memory":
        return MemoryStore()
    return FileStore(tmp_path / "data.json")


def test_round_trip(store):
    store.save("a", [1, 2])
    assert store.load("a") == [1, 2]


def test_unknown_key(store):
    assert store.load("missing") is None
```

```text
test_stores.py::test_round_trip[memory] PASSED                           [ 25%]
test_stores.py::test_round_trip[file] PASSED                             [ 50%]
test_stores.py::test_unknown_key[memory] PASSED                          [ 75%]
test_stores.py::test_unknown_key[file] PASSED                            [100%]
```

Four tests from two functions. Now you know that the fast fake and the real store behave alike. Add `test_tuple`, which saves `(1, 2)`: the memory store returns a tuple, the file store a list. The test finds a difference that would otherwise surprise you in production.

`request` is a special fixture. It tells a fixture who is asking: `request.param` is the present parameter, `request.node` is the test, and `request.config` is the configuration.

### Letting a test configure a fixture

With `indirect=True`, the value from `parametrize` goes to the fixture and not directly to the test:

```python
# test_roles.py
import pytest


@pytest.fixture
def user(request):
    role = getattr(request, "param", "guest")
    return {"name": "Any Name", "role": role}


def may_delete(user):
    return user["role"] == "admin"


@pytest.mark.parametrize("user", ["admin"], indirect=True)
def test_admin_may_delete(user):
    assert may_delete(user)


def test_guest_is_the_default(user):
    assert not may_delete(user)
```

Another way is a marker that the fixture reads, with `request.node.get_closest_marker("role")`. Both hide a step from the reader. Often a factory is clearer: `make_user(role="admin")` can be understood without knowing pytest well. Use `indirect` mainly when the expensive setup depends on the parameter.

### Choosing

| Need | Tool |
|---|---|
| Objects with small differences | factory fixture |
| All tests against several implementations | fixture with `params` |
| One test with several setups | `parametrize` with `indirect` |
| A fixture chosen by its name at run time | `request.getfixturevalue("name")` |

`getfixturevalue` is rarely needed. It prevents pytest from knowing the dependencies in advance, so `--setup-plan` cannot show them.

### Exercise

Write a fixture `make_user` that creates users with unique email addresses, `user1@example.com`, `user2@example.com`, and accepts a different `active` value. Write a test that two users differ in their email.

### Solution

```python
# test_make_user.py
from itertools import count

import pytest


@pytest.fixture
def make_user():
    numbers = count(1)

    def build(active=True):
        return {"email": f"user{next(numbers)}@example.com", "active": active}

    return build


def test_emails_are_unique(make_user):
    first, second = make_user(), make_user(active=False)
    assert first["email"] == "user1@example.com"
    assert first["email"] != second["email"]
    assert not second["active"]
```

The counter begins again in each test, because the fixture runs again. If the users are saved in a database that is shared by tests running at the same time, add something unique for each process too.

### Key points

- A factory fixture returns a function, so one fixture covers many variants and can clean up all of them.
- A fixture with `params` runs each test once for every value, which is ideal for comparing implementations.
- `indirect=True` sends the parameter to the fixture.
- Prefer the plainest tool that works, because hidden setup makes tests hard to read.

### Questions

Question: What is a factory fixture, and when do you use it?
Answer: It returns a function that creates objects, so a test can make several of them with different values, for example make_order(status="paid"). The fixture can remember what was created and clean it up. I use it when tests need objects with small differences, instead of many similar fixtures.

Question: How do you run the same tests against an in memory store and a real one?
Answer: With a fixture that has params, such as "memory" and "database", and creates the matching store from request.param. Every test that uses the fixture then runs once for each. This shows that the fake behaves like the real store.

Question: What does indirect=True do in parametrize?
Answer: The values go to the fixture with that name as request.param, not straight to the test. The fixture can then do the setup for each value. It is useful when creating the object is expensive or needs a cleanup.

Question: Why not import fixtures from a normal module into the tests?
Answer: It works partly, but linters see unused or shadowed names, and pytest may treat the imported fixture as defined in several places. The intended ways are conftest.py for a folder and a plugin for several projects. Plain helper functions without fixtures can be imported normally.
