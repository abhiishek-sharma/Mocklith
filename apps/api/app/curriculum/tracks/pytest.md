---
title: pytest
group: tools
summary: Test Python with plain asserts, reusable fixtures and clear failure reports.
aliases: py.test, pytest-xdist
---

# Basic

## Plain asserts and test discovery
pytest finds and runs tests by name. It looks for files called `test_*.py` or `*_test.py`, and in them for functions that start with `test` and classes that start with `Test`. You check results with a normal `assert`. When one fails, pytest shows the values on both sides, so you need no special methods. A function whose name does not match is ignored in silence. If you expect ten tests and see nine, compare the names. Useful options are `-k` to choose tests by part of the name, `-x` to stop at the first failure, `--lf` to run only the last failures and `-s` to see printed output while tests run.

```python
# test_cart.py
def total(prices):
    return sum(prices)


def test_total_of_two_items():
    assert total([2, 9]) == 11


def test_empty_cart_is_zero():
    assert total([]) == 0
```

Question: You wrote a new test, but pytest does not run it and shows no error. What do you check first?
Answer: Check the names. The file must match test_*.py or *_test.py, the function must start with test and a class with Test, because pytest ignores everything else without a message.

## Many cases from one test
Often you want the same check for several inputs. `@pytest.mark.parametrize` runs the test once for each set of values and reports each as its own test, so one failure does not hide the others, as it would in a loop. Give the cases ids when the values do not explain themselves. To check that code raises an error, use `with pytest.raises(ValueError)`, and add `match` to test part of the message. `match` is a regular expression searched in the text, so special characters need care. Put only the one line that should fail inside the `with` block. Otherwise the error may come from a line you did not mean.

```python
import pytest


def parse_age(text):
    age = int(text)
    if age < 0:
        raise ValueError("age must not be negative")
    return age


@pytest.mark.parametrize("text, expected", [("0", 0), ("42", 42)])
def test_valid_age(text, expected):
    assert parse_age(text) == expected


def test_negative_age():
    with pytest.raises(ValueError, match="negative"):
        parse_age("-1")
```

Question: Why is parametrize better than a loop over the cases inside one test?
Answer: Each case is reported as a separate test, so you see exactly which inputs fail. In a loop the first failure stops the test, and the cases after it are never checked.

# Intermediate

## Fixtures provide what a test needs
A fixture is a function that prepares something, such as a temporary database or a signed in client. A test asks for it by using its name as a parameter, and pytest runs it first. Code before `yield` is the setup, and code after it is the cleanup, which runs even when the test fails. The scope says how often it runs: for each test by default, or once per class, module, package or session. A wider scope saves time for slow things, but then tests share one object. If one test changes it, others are affected. A good mix is to start the database once per session and open a transaction for each test that is rolled back at the end.

```python
import sqlite3
import pytest


@pytest.fixture
def db():
    connection = sqlite3.connect(":memory:")
    connection.execute("CREATE TABLE item (name TEXT)")
    yield connection
    connection.close()


def test_insert(db):
    db.execute("INSERT INTO item VALUES ('pen')")
    count = db.execute("SELECT COUNT(*) FROM item").fetchone()[0]
    assert count == 1
```

Question: When is a session scoped fixture useful, and what is the danger?
Answer: It suits things that are slow to create, such as starting a database, because it is made once for the whole run. The danger is that all tests share it, so a change made by one test can break another.

## Built in helpers and patching
pytest comes with useful fixtures. `tmp_path` gives each test its own empty folder. `capsys` captures printed text, and `caplog` captures log messages. `monkeypatch` changes an attribute, a dictionary entry or an environment variable, and puts it back after the test. The usual trap with patching is where to do it. If `shop.py` says `from mailer import send`, it has its own name for that function. Changing `mailer.send` later has no effect on `shop`, so you must patch `shop.send`, the name that the code really uses. If you find yourself patching five things for one test, the function probably does too much, and passing its dependencies as arguments would be simpler.

```python
import os


def page_size():
    return int(os.environ.get("PAGE_SIZE", "20"))


def test_page_size_from_environment(monkeypatch):
    monkeypatch.setenv("PAGE_SIZE", "50")
    assert page_size() == 50


def test_writes_report(tmp_path):
    report = tmp_path / "report.txt"
    report.write_text("done")
    assert report.read_text() == "done"
```

Question: You patch mailer.send, but the function in shop.py still sends real mail. What is the likely reason?
Answer: The shop module imported the function by name, so it holds its own reference. Patch the name in the shop module, because that is the one its code looks up.

# Advanced

## Structuring fixtures in a large suite
Fixtures in a `conftest.py` file are available to all tests in that folder and below, without an import. A fixture deeper in the tree can replace one with the same name from above. This is handy, but in a big suite nobody knows where a fixture comes from. Keep each fixture near the tests that use it, and use `pytest --fixtures` or `--setup-plan` to see what runs. Use `autouse=True` rarely, since it changes tests that never mention it.

A fixture may only use fixtures of the same or a wider scope. A session fixture that asks for a function fixture gives an error, because the narrow one would end first. Setup runs in order of need, and cleanup in the reverse order. If setup fails before `yield`, the code after it does not run, so do one thing per fixture. When tests need objects with small differences, return a function that builds them, called a factory fixture.

```python
import pytest


@pytest.fixture
def make_order():
    created = []

    def build(quantity=1, status="new"):
        order = {"id": len(created) + 1, "quantity": quantity, "status": status}
        created.append(order)
        return order

    yield build
    created.clear()


def test_only_paid_orders_ship(make_order):
    orders = [make_order(), make_order(status="paid")]
    assert [o["id"] for o in orders if o["status"] == "paid"] == [2]
```

Question: Why may a session scoped fixture not use a function scoped one?
Answer: The function scoped fixture is cleaned up after each test, while the session fixture lives until the end. It would hold something that no longer exists, so pytest reports a scope error.

## Fast suites, markers and parallel runs
Before you make a suite parallel, find out where the time goes. `--durations=10` lists the slowest tests and their setup. Often a few fixtures cost most of it. Markers sort tests into groups, for example `slow`, so developers can leave them out while the build runs everything. Register your markers and turn on strict markers. Otherwise a spelling mistake makes a new marker, and the test silently leaves its group.

The plugin pytest-xdist runs tests in several processes with `-n auto`. Each process has its own session, so a session fixture runs once in each of them and not once in total. Shared resources, such as a database name or a port, must include the worker's id. Tests also run in a different order, which reveals tests that depended on each other. Treat `xfail` with care. With `strict=True`, a test that starts to pass is reported as a failure, so old marks get removed.

```toml
[tool.pytest.ini_options]
testpaths = ["tests"]
addopts = "--strict-markers"
markers = ["slow: needs more than a second"]
xfail_strict = true
```

Question: You add pytest-xdist, and a session fixture that creates the test database starts to fail. Why?
Answer: Each worker process has its own session, so the fixture runs once per worker and they all try to create the same database. Put the worker's id into the database name, or protect the shared setup with a lock.
