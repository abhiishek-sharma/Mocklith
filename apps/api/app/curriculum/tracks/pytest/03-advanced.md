---
title: In depth
level: advanced
---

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

### Key points

- The function scoped fixture is cleaned up after each test, while the session fixture lives until the end.

### Questions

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

### Key points

- Each worker process has its own session, so the fixture runs once per worker and they all try to create the same database.

### Questions

Question: You add pytest-xdist, and a session fixture that creates the test database starts to fail. Why?
Answer: Each worker process has its own session, so the fixture runs once per worker and they all try to create the same database. Put the worker's id into the database name, or protect the shared setup with a lock.
