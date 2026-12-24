---
title: Going further
level: intermediate
---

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

### Key points

- It suits things that are slow to create, such as starting a database, because it is made once for the whole run.

### Questions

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

### Key points

- The shop module imported the function by name, so it holds its own reference.

### Questions

Question: You patch mailer.send, but the function in shop.py still sends real mail. What is the likely reason?
Answer: The shop module imported the function by name, so it holds its own reference. Patch the name in the shop module, because that is the one its code looks up.
