---
title: Real applications and large suites
level: advanced
---

## Testing a web application with its database
A web application joins routing, input checks, logic and a database. You want tests that use all of them together, and yet each test must start clean and take a few milliseconds. This lesson builds such a setup. It uses FastAPI and SQLite, so that you can run it. The structure is the same with Flask or Django and with a larger database.

### The application

```python
# app.py
import sqlite3

from fastapi import Depends, FastAPI, HTTPException
from pydantic import BaseModel, Field

app = FastAPI()


def get_db():
    connection = sqlite3.connect("shop.db", check_same_thread=False)
    try:
        yield connection
    finally:
        connection.close()


class NewItem(BaseModel):
    name: str = Field(min_length=1)
    price: int = Field(ge=0)


@app.post("/items", status_code=201)
def add_item(item: NewItem, db=Depends(get_db)):
    sql = "INSERT INTO item (name, price) VALUES (?, ?)"
    return {"id": db.execute(sql, (item.name, item.price)).lastrowid}


@app.get("/items/{item_id}")
def read_item(item_id: int, db=Depends(get_db)):
    sql = "SELECT name, price FROM item WHERE id = ?"
    row = db.execute(sql, (item_id,)).fetchone()
    if row is None:
        raise HTTPException(404, "no such item")
    return {"name": row[0], "price": row[1]}
```

The important part is that the routes **receive** their connection from `get_db` and do not open it themselves. This is the seam that the tests use. (A real application would also commit in `get_db` after a successful request.)

### Three fixtures

```python
# conftest.py
import sqlite3

import pytest
from fastapi.testclient import TestClient

from app import app, get_db


@pytest.fixture(scope="session")
def database(tmp_path_factory):
    path = tmp_path_factory.mktemp("db") / "test.db"
    connection = sqlite3.connect(
        path, isolation_level=None, check_same_thread=False
    )
    connection.execute(
        "CREATE TABLE item (id INTEGER PRIMARY KEY, name TEXT, price INTEGER)"
    )
    yield connection
    connection.close()


@pytest.fixture
def db(database):
    database.execute("BEGIN")
    yield database
    database.execute("ROLLBACK")


@pytest.fixture
def client(db):
    app.dependency_overrides[get_db] = lambda: db
    yield TestClient(app)
    app.dependency_overrides.clear()
```

Read them from top to bottom:

- `database` lives for the whole run. Here it creates a table. In a real project it starts the database, often in a container, and runs the migrations.
- `db` opens a transaction for each test and undoes it. That takes almost no time.
- `client` tells the application to use the connection of the test. `dependency_overrides` is a dictionary of FastAPI that replaces a dependency. Then the test client sends requests directly into the application, without a network.

### The tests

```python
# test_items.py
import pytest


def test_added_item_can_be_read(client):
    added = client.post("/items", json={"name": "pen", "price": 2})
    assert added.status_code == 201

    answer = client.get(f"/items/{added.json()['id']}")

    assert answer.json() == {"name": "pen", "price": 2}


def test_unknown_item(client):
    assert client.get("/items/999").status_code == 404


@pytest.mark.parametrize(
    "body", [{"name": "", "price": 2}, {"name": "x", "price": -1}, {}]
)
def test_bad_input_saves_nothing(client, db, body):
    assert client.post("/items", json=body).status_code == 422
    assert db.execute("SELECT COUNT(*) FROM item").fetchone() == (0,)
```

The last test asks for `client` and `db`. Both share the same connection, because a fixture runs once per test. So the test can look directly at the table and check that a refused request left no trace.

### Logged in users

Do not go through the login page in each test. Replace the dependency that finds the current user, or create a token with the same function that the application uses. A factory is practical: `client_as(role="admin")`. Then write the tests that people forget: no login gives 401, and a user who asks for the data of somebody else gets 403 or 404.

### Limits of the rollback

The transaction method fails if the application commits. A commit would end the transaction of the test, and the rows would stay. ORMs offer a way out with **savepoints**: the commit of the application then ends only an inner transaction. If this is too complicated, or if several connections are used, empty the tables before each test. It is slower but simple. And always use the same kind of database as in production.

### Exercise

Add an endpoint `DELETE /items/{id}` in your mind. It answers 204 for an existing item and 404 for an unknown one. Which tests do you write, and which fixtures do you need?

### Solution

- Add an item, delete it, expect 204, and then `GET` gives 404. That checks the effect and not only the status.
- Delete an unknown ID and expect 404.
- Add two items, delete one, and the other one is still there. This finds a missing `WHERE`, which the first test does not notice.
- If only admins may delete: a normal user gets 403, and the item is still there.

The fixtures `client` and `db` are enough. A factory `make_item` that inserts rows directly would shorten the preparation.

### Key points

- Let routes receive their database connection, so that tests can replace it.
- A session fixture creates the database, and a function fixture wraps each test in a transaction.
- Check the status, the body and the effect in the database.
- The rollback fails if the application commits on that connection, so use savepoints or empty the tables.

### Questions

Question: How do you structure the fixtures for a web application with a database?
Answer: A session scoped fixture starts the database and creates the schema. A function scoped one opens a transaction and rolls it back after each test. A third creates the test client and makes the application use that connection. So setup is slow only once, and each test starts clean.

Question: How do you test endpoints that need a login?
Answer: I replace the dependency that returns the current user, or create a valid token directly, so that not every test goes through the login. One or two tests cover the login itself. For each protected endpoint I also test no login and the wrong user.

Question: Rows from one test are visible in another, although you roll back after each test. What do you look for?
Answer: Probably the application commits, or it uses another connection than the test. I check which connection the application gets and whether a commit ends the outer transaction. Savepoints or emptying the tables before each test solve it.

Question: Why use the test client and not call the route function directly?
Answer: The client covers the routing, the reading and checking of the input, dependencies, error handling and the status code. A direct call skips all this. Logic that deserves many cases belongs in a function of its own, which I then test directly.

## Testing async code
An `async` function does not run when you call it. It returns a coroutine, and an **event loop** has to run it. pytest alone does not do that. If you write `async def test_x()`, it fails with a message that async functions are not natively supported. You need either a plugin or a normal test that starts the loop.

### Without a plugin

```python
# test_plain.py
import asyncio


async def fetch_all(names, load):
    return await asyncio.gather(*(load(name) for name in names))


def test_results_keep_their_order():
    async def load(name):
        await asyncio.sleep(0.02 if name == "slow" else 0)
        return name.upper()

    result = asyncio.run(fetch_all(["slow", "fast"], load))

    assert result == ["SLOW", "FAST"]
```

`asyncio.run` starts a loop, waits for the coroutine and closes the loop. For a few tests this is enough and needs no package.

### With a plugin

Two plugins are common. **pytest-asyncio** is made for asyncio. **anyio** comes with a plugin of its own and is already installed if you use FastAPI or httpx.

```python
# test_anyio.py
import pytest


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.fixture
async def queue():
    items = []
    yield items
    items.clear()


@pytest.mark.anyio
async def test_put(queue):
    queue.append("job")
    assert queue == ["job"]
```

The mark says that this test runs in a loop. Fixtures can be `async` too, so they may open and close asynchronous connections. `anyio_backend` chooses asyncio. Without it, the plugin runs each test on every backend that it supports, and one of them needs another package.

With pytest-asyncio you write `@pytest.mark.asyncio` for the test and `@pytest_asyncio.fixture` for the fixture. If you set `asyncio_mode = "auto"` in the configuration, both marks can be left out. Choose one plugin for the project.

### The loop is part of the setup

Each test usually gets a **new** event loop. An object that belongs to one loop, such as a connection pool, cannot be used in another. So a session fixture that opens a pool and a test with its own loop do not fit together. You then see errors such as `attached to a different loop` or `Event loop is closed`. Either create the pool for each test, or tell the plugin to use one loop for the whole session. In pytest-asyncio, both the fixture and the test have a `loop_scope` for this.

### Mocks that can be awaited

A normal `Mock` returns a value at once, but the code writes `await client.get()`. Use `AsyncMock`:

```python
# test_client.py
import asyncio
from unittest.mock import AsyncMock

import pytest


async def temperature(client, city):
    async with asyncio.timeout(0.05):
        data = await client.get(city)
    return data["temp"]


def test_reads_the_temperature():
    client = AsyncMock()
    client.get.return_value = {"temp": 7}

    assert asyncio.run(temperature(client, "Oslo")) == 7
    client.get.assert_awaited_once_with("Oslo")


def test_gives_up_on_a_slow_service():
    async def slow(city):
        await asyncio.sleep(10)

    client = AsyncMock()
    client.get.side_effect = slow

    with pytest.raises(TimeoutError):
        asyncio.run(temperature(client, "Oslo"))
```

`assert_awaited_once_with` is stricter than `assert_called_once_with`. It notices when the code calls the function but forgets `await`. The second test does not take ten seconds, because the time limit cancels the waiting.

### A missing await

This test looks right and checks nothing:

```python
async def is_open(shop):
    return False


def test_shop_is_open():
    assert is_open("any")
```

`is_open("any")` returns a coroutine object, and an object is true. The test passes. Python prints the warning `coroutine 'is_open' was never awaited`. Turn warnings into errors in your configuration, and such a test fails.

### Waiting in tests

For background work, do not write `await asyncio.sleep(1)` and hope. Wait for a sign: an `asyncio.Event` that the code sets, or a queue whose `join()` returns. Put a time limit around it, so that a fault shows up as a failure and not as a test that hangs forever.

### Exercise

A function `notify(users, send)` sends to all users at the same time and returns how many sends failed. Write it and a test in which one of three sends raises an error.

### Solution

```python
# test_notify.py
import asyncio
from unittest.mock import AsyncMock


async def notify(users, send):
    results = await asyncio.gather(
        *(send(user) for user in users), return_exceptions=True
    )
    return sum(isinstance(result, Exception) for result in results)


def test_one_failure_does_not_stop_the_others():
    send = AsyncMock(side_effect=[None, ConnectionError(), None])

    assert asyncio.run(notify(["a", "b", "c"], send)) == 1
    assert send.await_count == 3
```

Without `return_exceptions=True`, the first error would be raised at once, and the test would fail with a `ConnectionError`.

### Key points

- pytest needs a plugin such as pytest-asyncio or anyio for `async def` tests, or a normal test with `asyncio.run`.
- Objects such as connection pools belong to one event loop, so their fixture and the test must share it.
- Use `AsyncMock` and check that calls were awaited.
- A coroutine object is true, so a missing `await` can make a test pass. Turn warnings into errors.

### Questions

Question: You write an async test function, and pytest does not run it properly. What is missing?
Answer: pytest itself has no event loop for tests. I need a plugin such as pytest-asyncio or anyio with its mark, or I write a normal test that calls asyncio.run. In automatic mode, pytest-asyncio needs no mark for each test.

Question: What does "attached to a different loop" mean in a test run?
Answer: An object, for example a connection pool from a session fixture, was created in one event loop and is used in another. By default each test gets a new loop. I create the object in each test or configure fixture and tests to share one loop.

Question: How do you mock a function that the code awaits?
Answer: With AsyncMock, whose calls return something that can be awaited. return_value and side_effect work as usual. I use assert_awaited_once_with instead of the called version, because it also notices a forgotten await.

Question: How can a test for async code pass although it checks nothing?
Answer: If the await is missing, the call returns a coroutine object, and this object is always true, so assert accepts it. The function never ran. Python only gives a warning, so I turn warnings into errors in the configuration.

## Hooks, plugins and how pytest works
Up to now you used what pytest offers. In a large project you sometimes want to change pytest itself: a new command line option, a rule for all slow tests, extra information in the report. For this you need to know what happens during a run.

### The phases of a run

1. **Start**: read the configuration, load plugins and the `conftest.py` files at the start folder.
2. **Collection**: walk through the folders, import the test files, find functions and classes, and create one **item** for each test and each case of `parametrize`.
3. **Running**: for each item, set up the fixtures, call the test, clean up. This gives up to three reports: setup, call and teardown.
4. **Report**: print the summary and set the exit code.

An important consequence: test files are **imported** during collection. Code at the top level of a file runs even if you select a single test with `-k`. A database connection at the top level slows down each run and may break it. Put it into a fixture.

Before the import, pytest rewrites the assert statements of test files, `conftest.py` and plugins. A helper module of your own, such as `tests/helpers.py`, is not rewritten, so a failed assert there shows no values. Tell pytest about it early, in the top `conftest.py`:

```python
pytest.register_assert_rewrite("tests.helpers")
```

### Hooks

At each step pytest calls functions with fixed names, the **hooks**. You define such a function in `conftest.py`, and pytest calls it.

```python
# conftest.py
import pytest


def pytest_addoption(parser):
    parser.addoption("--slow", action="store_true", help="run slow tests too")


def pytest_configure(config):
    config.addinivalue_line("markers", "slow: takes more than a second")


def pytest_collection_modifyitems(config, items):
    if config.getoption("--slow"):
        return
    skip = pytest.mark.skip(reason="needs --slow")
    for item in items:
        if "slow" in item.keywords:
            item.add_marker(skip)
```

```python
# test_year.py
import pytest


@pytest.mark.slow
def test_full_year():
    assert True


def test_one_day():
    assert True
```

`pytest` now reports `1 passed, 1 skipped`, and `pytest --slow` runs both. The first hook adds the option, the second registers the mark, and the third receives the list of all collected items and may change it, sort it or shorten it.

| Hook | Use |
|---|---|
| `pytest_addoption` | own command line options |
| `pytest_configure` | register marks, prepare global things |
| `pytest_collection_modifyitems` | filter, sort or mark tests |
| `pytest_generate_tests` | create cases for tests from data |
| `pytest_runtest_makereport` | see the result of each phase, for example for a screenshot |
| `pytest_terminal_summary` | add lines at the end of the report |

Hooks are powerful and invisible to someone who reads a test. Two or three in a project are fine. Twenty are a second framework that nobody understands.

### From conftest.py to a plugin

A **plugin** is a module with fixtures and hooks. If several projects need the same ones, move them into a package and declare it in its `pyproject.toml`:

```toml
[project.entry-points.pytest11]
our_tools = "our_tools.pytest_plugin"
```

pytest finds everything that is installed under the name `pytest11` and loads it by itself. This is how all public plugins work. `pytest --trace-config` shows what is loaded, and `-p no:name` turns one off. This helps when you suspect that a plugin causes strange behavior.

You can test a plugin with the fixture `pytester`, which runs pytest inside a test:

```python
# test_plugin.py
pytest_plugins = ["pytester"]


def test_slow_tests_are_skipped(pytester):
    pytester.makeconftest(
        """
        def pytest_collection_modifyitems(items):
            items[:] = [item for item in items if "slow" not in item.name]
        """
    )
    pytester.makepyfile("def test_slow(): pass\ndef test_fast(): pass")

    result = pytester.runpytest()

    result.assert_outcomes(passed=1)
```

### Plugins worth knowing

| Plugin | Purpose |
|---|---|
| pytest-cov | coverage report |
| pytest-xdist | several processes |
| pytest-mock | the `mocker` fixture |
| pytest-asyncio | async tests |
| pytest-randomly | random order and fixed seeds |
| pytest-django, pytest-playwright | support for Django and for browsers |

Each plugin is code that runs in all your tests and must be updated. Add one when it solves a problem that you have.

### Exercise

A team wants every test that uses the fixture `browser` to get the mark `ui` automatically. Which hook do you use, and how?

### Solution

```python
# in conftest.py
import pytest


def pytest_collection_modifyitems(items):
    for item in items:
        if "browser" in getattr(item, "fixturenames", ()):
            item.add_marker(pytest.mark.ui)
```

Every collected test function has the list `fixturenames`, also with fixtures that are used indirectly. `pytest -m "not ui"` then works without a single mark in the test files, because the selection with `-m` happens after this hook of your `conftest.py`.

### Key points

- pytest first imports all test files and only then runs tests, so keep the top level of test files cheap.
- Hooks are functions with fixed names in `conftest.py` or in a plugin.
- `pytest_collection_modifyitems` can mark, sort or filter all tests.
- A plugin is a package with the entry point `pytest11`, and `pytester` tests it.

### Questions

Question: What happens between typing pytest and the first test?
Answer: pytest reads the configuration, loads plugins and conftest files, and then collects: it imports the test modules, rewriting their asserts, and creates an item for each test and each parametrized case. After filters such as -k are applied, it sets up fixtures and runs the items.

Question: Why is it a bad idea to open a database connection at the top level of a test file?
Answer: The file is imported during collection, so the connection opens in every run, even when none of its tests is selected. If it fails, the collection breaks. In a fixture it opens only when a test needs it, and it is closed properly.

Question: How would you add a command line option that turns slow tests on?
Answer: In conftest.py I add the option in pytest_addoption. In pytest_collection_modifyitems I check it and add a skip mark to all items with the mark slow if the option is missing. A simpler way without code is pytest -m "not slow".

Question: What is the difference between conftest.py and a plugin?
Answer: Both can hold fixtures and hooks. conftest.py belongs to a folder of one project and is found by its location. A plugin is an installed package that registers itself through the entry point pytest11 and works in every project where it is installed.

## Fast suites, parallel runs and coverage in the build
A suite of 20 seconds is run after each change. A suite of 20 minutes is run by the server only, and people wait for it or stop caring. Speed is therefore not a luxury. The way to it begins with measuring.

### Where does the time go?

```bash
pytest --durations=10 --durations-min=0.1
```

```text
============================= slowest 10 durations =============================
3.42s setup    tests/test_orders.py::test_new_order
1.20s call     tests/test_export.py::test_large_export
0.51s call     tests/test_retry.py::test_gives_up
```

Look at the word in the middle. `setup` means that a fixture is slow, `call` is the test itself. The usual findings:

- **A fixture with too narrow a scope.** A database is created for each test. Widen the scope and reset the state cheaply.
- **Real waiting.** The code sleeps between tries. Pass the pause in as a parameter and use 0 in tests.
- **Real network calls** that nobody noticed.
- **Slow password hashing.** Use a cheap setting in tests.
- **Slow collection.** Heavy imports at the top of files. `pytest --collect-only -q` shows how long this alone takes.

Repair these first. Often the time is cut in half before you think about more processes.

### Several processes with pytest-xdist

```bash
pytest -n auto
```

The plugin starts several worker processes and distributes the tests. `auto` takes a number that fits the processor. `--dist loadfile` keeps all tests of a file in one process, which helps when they share an expensive module fixture.

What changes with this:

- **Each worker has its own session.** A session fixture runs once **per worker**, not once in total. If it creates the database `test_shop`, four workers create it four times and disturb each other. Give each its own name:

```python
@pytest.fixture(scope="session")
def database_name(worker_id):
    return f"test_shop_{worker_id}"
```

`worker_id` is `gw0`, `gw1` and so on, or `master` without parallel running.

- **Ports, files and accounts** also need one version for each worker. Use port 0 and `tmp_path`.
- **The order changes**, so tests that secretly depend on each other begin to fail. The fault was there before.
- **Output with `-s` and the debugger do not work in workers.** Use `-n 0` for searching.

For a short suite, starting the workers costs more than it saves.

### Coverage

```bash
pytest --cov=shop --cov-branch --cov-report=term-missing
```

The plugin pytest-cov measures which lines and branches ran and lists the missing ones. Read it as a list of questions: does this line matter, and why does no test reach it? A high number does not prove good tests, because a line can run without any check. For a build, a useful rule is that new code is covered and the total does not fall. `--cov-fail-under=80` stops the build below a limit.

### A build job

```yaml
steps:
  - run: python -m pip install -e ".[test]"
  - run: ruff check .
  - run: >
      pytest -n auto --cov=shop --cov-branch
      --junitxml=report.xml
```

`--junitxml` writes the results in a format that nearly every build server can show, with times and history. Run the same command that developers use. Test on the oldest and the newest Python version that you support.

For a large repository, split the suite over several machines, or run on each push only what the change can affect, and everything before the release.

### A test that hangs

Without a limit, a hanging test blocks the build for an hour. Set `faulthandler_timeout = 60` in the configuration. If a test takes longer than 60 seconds, pytest prints the stack of all threads, so you see where it waits. This only prints and does not stop the test. The plugin pytest-timeout can also end it.

### Exercise

A suite takes 9 minutes. `--durations` shows 300 lines like `1.5s setup ... ` for the fixture `app`, and the calls take 0.1 seconds each. After you add `-n 4`, it takes 3 minutes. What do you say about this solution?

### Solution

The processes hide the real cause. 300 times 1.5 seconds are 450 seconds, so the setup of `app` is five sixths of the time. If the application is created once per session and only its state is reset for each test, the suite takes about 30 to 60 seconds in a **single** process. After that, `-n 4` can still help, but it is perhaps no longer needed. Measure first, repair the big item, and add machines last.

### Key points

- Measure with `--durations` and look at whether setup or call is slow.
- Widen the scope of slow fixtures and remove real waiting before you add processes.
- With xdist each worker has its own session, so databases and ports need the worker ID in their name.
- Coverage shows code without tests, not the quality of tests.
- Print a stack trace for tests that hang.

### Questions

Question: You add pytest-xdist, and a session fixture that creates the test database starts to fail. Why?
Answer: Each worker process has its own session, so the fixture runs once per worker, and they all try to create the same database. I put the worker_id into the name of the database, or I protect a single shared setup with a file lock.

Question: How do you make a slow pytest suite faster?
Answer: I start with --durations to see whether setup or the tests take the time. Then I widen the scope of expensive fixtures, remove sleeps and network calls, and make password hashing cheap. After this I run in parallel with xdist, and I move rare heavy tests to a nightly run.

Question: Tests pass one after the other but fail with -n auto. What do you check?
Answer: Shared things: the same database, port, file or account in several workers, and tests that rely on the order or on a module variable set by another test. I run with -n 0 and random order to find the ones that depend on the order.

Question: What does pytest --cov tell you, and what does it not tell you?
Answer: It tells which lines, and with --cov-branch which branches, were executed during the tests. It does not tell whether the results were checked. I use it to find important code without tests, not as proof of quality.

## Keeping an old suite healthy
A suite with 3000 tests, written by thirty people over eight years, has its own problems. Some tests still use `unittest`. Some pass only in one order. Nobody dares to delete anything. This lesson collects the tools for such a suite.

### Moving from unittest

pytest runs `unittest.TestCase` classes without any change. So begin by simply running `pytest` in the old project. New tests are written as functions, and old ones are changed when somebody works on them anyway.

| unittest | pytest |
|---|---|
| `self.assertEqual(a, b)` | `assert a == b` |
| `self.assertIn(x, items)` | `assert x in items` |
| `with self.assertRaises(E):` | `with pytest.raises(E):` |
| `setUp`, `tearDown` | fixture with `yield` |
| `setUpClass` | fixture with `scope="class"` |
| `self.subTest` | `parametrize` or `subtests` |

One trap: a method in a `TestCase` class cannot receive fixtures as parameters, and `parametrize` does not work there. An `autouse` fixture in the class works, and this makes a slow change possible:

```python
# test_old.py
import unittest

import pytest


class OldTest(unittest.TestCase):
    @pytest.fixture(autouse=True)
    def _folder(self, tmp_path):
        self.folder = tmp_path

    def test_folder_is_empty(self):
        self.assertEqual(list(self.folder.iterdir()), [])
```

### Tests that depend on the order

Here is a pair with a hidden link:

```python
# test_linked.py
cart = []


def test_add():
    cart.append("pen")
    assert cart == ["pen"]


def test_total_items():
    assert len(cart) == 1
```

Both pass together, and `test_total_items` fails alone. The plugin pytest-randomly runs tests in random order, so such pairs are found early. It prints the seed at the start, and `--randomly-seed=1234` repeats the same order.

To find the partner of a test that fails only in the full run, cut the suite in halves:

1. Run the failing test together with the first half of the tests before it.
2. If it fails, the guilty test is in this half. Otherwise it is in the other one.
3. Repeat with half of the rest. A thousand tests take about ten steps.

You can give several node IDs on one command line, and pytest runs them in this order: `pytest tests/test_a.py tests/test_b.py::test_x`. When you have the pair, `--setup-show` shows which wide fixtures they share.

### Helpers that help

Put repeated **checks** into normal functions with a clear name, and let them say what is wrong:

```python
# test_invoice.py
def assert_invoice(invoice, *, total, lines):
    __tracebackhide__ = True
    assert invoice["total"] == total
    assert len(invoice["lines"]) == lines


def test_invoice():
    invoice = {"total": 12, "lines": ["pen", "ink"]}
    assert_invoice(invoice, total=12, lines=2)
```

With `__tracebackhide__ = True`, a failure is reported at the line in the test and not inside the helper. The star in the parameter list forces callers to name the values, so the call can be read.

Do not hide the whole test in helpers. If a test consists of `do_everything(7, True)`, nobody can learn anything from its failure.

### Examples in documentation

`pytest --doctest-modules` also runs the examples in docstrings, the lines that begin with `>>>`. This keeps documentation true. It is not a place for edge cases, because twenty examples make a docstring unreadable.

### Deleting tests

A test may go when it checks something that no longer matters, when another test covers the same with more clarity, or when it breaks with each change and has never found a bug. Look at the history of the file: if every change to it was "fix test", it costs more than it gives. Say in the commit why you delete it. A smaller suite that people trust protects more than a large one that they ignore.

### Exercise

`pytest tests/test_mail.py` passes. In the full run `test_mail_uses_default_sender` fails with the sender `"test@example.com"`. Describe how you find the cause.

### Solution

1. The value is a hint. Search the test folder for `"test@example.com"`. Probably another test sets this sender in a global configuration.
2. Run this suspect together with the failing test: `pytest tests/test_admin.py tests/test_mail.py`. If it fails, you have the pair.
3. Look at how the suspect sets the value. An assignment such as `config.SENDER = "..."` stays after the test. Replace it with `monkeypatch.setattr(config, "SENDER", "...")`.
4. Turn on random order in the build, so that the next link of this kind is found within days.

If the search in step 1 finds nothing, cut the list of earlier tests in halves until the partner is found.

### Key points

- pytest runs unittest classes, so you can move step by step.
- Random order finds hidden links, and cutting in halves finds the guilty test.
- Share checks through well named helper functions with keyword arguments.
- Delete tests that never find anything and break with every change.

### Questions

Question: How do you move a project from unittest to pytest?
Answer: I run the existing tests with pytest first, since it supports TestCase classes. New tests are plain functions with fixtures, and I convert old ones when I touch them. An autouse fixture can bring things such as tmp_path into old classes. A big rewrite in one step brings risk and no new protection.

Question: A test fails only in the full run. How do you find the test that causes it?
Answer: I run the failing test together with half of the tests that come before it and keep the half that makes it fail, until one test is left. Then I look for what both share, such as a global setting, a cache or a session fixture. Assignments without cleanup are the usual cause, and monkeypatch solves them.

Question: What does pytest-randomly do, and why would you use it?
Answer: It shuffles the order of the tests and sets the random seeds, and it prints the seed so that a run can be repeated. Tests that depend on each other then fail soon after they were written, instead of years later when somebody runs one alone.

Question: When do you delete a test?
Answer: When the behavior is no longer wanted, when a clearer test covers the same, or when it is tied so closely to the implementation that it breaks with each change and never found a bug. I explain it in the commit. Keeping useless tests costs time and trust.
