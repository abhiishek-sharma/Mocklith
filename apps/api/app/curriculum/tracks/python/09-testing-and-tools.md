---
title: Testing, debugging and project setup
level: intermediate
---

## Testing with pytest
You change one line, and something else breaks two weeks later. Testing by hand does not scale: nobody repeats fifty checks after each change. An **automated test** is a small function that calls your code and compares the result with what you expect. A computer runs all of them in seconds.

Python has `unittest` in its library, but most projects use **pytest**, which you install with `python -m pip install pytest`. Here is the code to test, in `cart.py`.

```python
def total(prices, discount=0):
    if not 0 <= discount <= 100:
        raise ValueError(f"discount must be 0 to 100, got {discount}")
    return sum(prices) * (100 - discount) // 100
```

And here are the tests, in `test_cart.py`.

```python
import pytest

from cart import total


def test_adds_all_prices():
    assert total([100, 50]) == 150


def test_empty_cart_costs_nothing():
    assert total([]) == 0


@pytest.mark.parametrize(
    "discount, expected",
    [(0, 200), (10, 180), (100, 0)],
)
def test_discount(discount, expected):
    assert total([150, 50], discount) == expected


def test_refuses_wrong_discount():
    with pytest.raises(ValueError, match="got 120"):
        total([100], discount=120)
```

Run `python -m pytest` in the project folder. pytest finds files named `test_*.py` and runs the functions whose names start with `test_`.

- A test uses a plain `assert`. If it is false, the test fails.
- `parametrize` runs the same test once for each row. That gives three tests here, and each is reported alone.
- `pytest.raises` checks that the block raises this error. If nothing is raised, the test fails. `match` searches the message with a regular expression.

### Reading a failure

Suppose that a test expects 90 for a price of 99 with 10 percent off.

```text
    def test_rounds_down():
>       assert total([99], discount=10) == 90
E       assert 89 == 90
E        +  where 89 = total([99], discount=10)

test_cart.py:27: AssertionError
```

The line with `>` failed. The lines with `E` show both sides. Now think: is the code wrong or the test? The exact value is 89.1, and the function rounds down, so here the test is wrong. A failing test asks a question. It does not always point at the code.

### What makes a good test

Arrange the data, act once, and check the result. One test should check one behavior, and its name should say which: `test_empty_cart_costs_nothing` tells you what broke without opening the file.

Test **what** the function does, not **how**. If you rewrite the inside and the results stay the same, no test should fail. Look for the edges: nothing, one item, the smallest and the largest allowed value, one step beyond, the wrong type of input, and duplicates. Most bugs live there.

When you fix a bug, first write a test that fails because of it. Then repair the code until the test passes. You have proof that the repair works, and the bug cannot return unseen.

### Useful options

| Command | Effect |
|---|---|
| `pytest -q` | short output |
| `pytest -x` | stop at the first failure |
| `pytest -k discount` | only tests whose name fits |
| `pytest --lf` | only those that failed last time |
| `pytest -s` | show what the code prints |
| `pytest --pdb` | open the debugger at a failure |

**Coverage**, measured with the plugin `pytest-cov`, shows which lines ran during the tests. A line that never ran is surely not tested. But a line that ran is not surely right: a test without a good `assert` covers a lot and checks nothing. Use the number to find gaps, not as a goal.

### Exercise

Write tests for `slug(title)`, which should turn `"  Hello, World! "` into `"hello-world"`. Choose at least four cases, with edges, and put them in one table. Then write the function so that they pass.

### Solution

```python
import re

import pytest


def slug(title):
    return "-".join(re.findall(r"[a-z0-9]+", title.lower()))


CASES = [
    ("  Hello, World! ", "hello-world"),
    ("Tea", "tea"),
    ("a -- b", "a-b"),
    ("Top 10", "top-10"),
    ("", ""),
    ("!?", ""),
]


@pytest.mark.parametrize("title, expected", CASES)
def test_slug(title, expected):
    assert slug(title) == expected


for title, expected in CASES:
    test_slug(title, expected)
print("all", len(CASES), "cases pass")
```

Output:
```text
all 6 cases pass
```

The loop at the end only shows the result here. pytest would call the test itself. The last two cases raise a real question: should an empty result be allowed, or is it an error? Writing tests brings up such questions early.

### Key points

- pytest runs functions named `test_*` in files named `test_*.py`, with a plain `assert`.
- `parametrize` runs one test with many rows, and `pytest.raises` checks for an error.
- Test behavior and edges, not the inner steps.
- For each bug, write a failing test first and then the repair.
- Coverage shows what is not tested. It does not prove that the rest is right.

### Questions

Question: You get a bug report. What do you do before you change the code?
Answer: I write a test that reproduces the bug and see it fail. That proves that I understand the cause. Then I repair the code until the test passes, and the test stays to stop the bug from coming back.

Question: Does 100 percent coverage mean that the code is correct?
Answer: No. It means that every line ran at least once. The tests may lack a real check, and combinations of values or missing features do not show up. I use coverage to find untested code.

Question: How do you test that a function raises an error?
Answer: I call it inside with pytest.raises(ValueError, match="..."). The test fails if no error or another type is raised, and match checks the message. I keep only the call that should fail inside the block.

Question: What is the benefit of parametrize over a loop inside one test?
Answer: Each row is its own test. One failing row does not hide the others, and the report names the values. With a loop, the test stops at the first wrong case.

## Fixtures, fakes and testable design
Simple functions are easy to test. Real code reads files, asks the clock, calls web services and writes to databases. If a test really did all that, it would be slow, and it would fail when the network is down. This lesson shows how to test such code.

### Fixtures

Many tests need the same preparation. A **fixture** is a function that prepares something. A test asks for it by naming it as a parameter.

```python
import json
from datetime import datetime, timezone

import pytest

from report import save_report


@pytest.fixture
def rows():
    return [{"item": "lamp", "sold": 4}]


def test_saves_rows_and_time(tmp_path, rows):
    file = tmp_path / "report.json"
    noon = datetime(2026, 5, 4, 12, tzinfo=timezone.utc)
    save_report(file, rows, now=noon)
    saved = json.loads(file.read_text(encoding="utf-8"))
    assert saved["rows"] == rows
    assert saved["created"] == "2026-05-04T12:00:00+00:00"
```

pytest sees the parameter `rows`, runs the fixture with this name and passes the result. Each test gets a fresh one, so tests cannot disturb each other. A fixture can also use `yield`: what comes after it is the cleanup, as in a context manager. With `scope="session"` it is made once for all tests, which is good for something slow such as a database server.

Some fixtures are built in.

- `tmp_path` is an empty folder for this test.
- `monkeypatch` changes an attribute, a dict entry or an environment variable and restores it afterwards.
- `capsys` gives you what the code printed.
- `caplog` gives you the log messages.

Put shared fixtures in a file named `conftest.py`. pytest finds it without an import.

### Give the function what it needs

Look at the parameter `now` in the test. The function does not take the time in secret. It accepts it.

```python
import json
from datetime import datetime, timezone


def save_report(path, rows, now=None):
    now = now or datetime.now(timezone.utc)
    data = {"created": now.isoformat(), "rows": rows}
    path.write_text(json.dumps(data), encoding="utf-8")
```

This idea is called **dependency injection**: a function gets the clock, the random source or the web client from outside. In production it uses the real one, and in a test you pass your own. Most "hard to test" code becomes easy when you apply it, and the function also becomes more honest about what it needs.

### Fakes and mocks

For a web client, pass a small object that behaves the same but touches no network. This is a **fake**.

```python
from unittest.mock import Mock


def load_name(client, user_id):
    user = client.get(f"/users/{user_id}")
    return user["name"] if user else "unknown"


class FakeClient:
    def __init__(self, users):
        self.users = users

    def get(self, path):
        return self.users.get(path)


fake = FakeClient({"/users/1": {"name": "Mina"}})
assert load_name(fake, 1) == "Mina"
assert load_name(fake, 2) == "unknown"

mock = Mock()
mock.get.return_value = {"name": "Omar"}
assert load_name(mock, 5) == "Omar"
mock.get.assert_called_once_with("/users/5")
print("ok")
```

Output:
```text
ok
```

A `Mock` accepts any call and records it. `return_value` sets the answer, and `side_effect` can raise an error or give several answers in turn. It is quick to write, but it has a danger: `mock.gett(...)`, a spelling mistake, works as well. `create_autospec(RealClient)` makes a mock that allows only what the real class has.

If you cannot pass the object in, `unittest.mock.patch` replaces a name during a test. Patch it **where it is used**, not where it was defined. If `shop.py` says `from mail import send`, you must patch `shop.send`, because `shop` has its own name for the function.

> Do not mock everything. A test full of mocks repeats the code and passes even when the real parts do not fit together. Use real objects when they are fast, and fakes at the borders: network, clock, payment.

### Three sizes of tests

Many **unit tests** check single functions and run in milliseconds. Some **integration tests** check that parts work together, for example your code with a real database. A few **end-to-end tests** use the whole program as a user would. The larger the test, the slower it is, and the more reasons it has to fail.

A test that sometimes fails without a change is called **flaky**. Usual causes are the real time, random values, the order of a set, tests that share data, and waiting a fixed time for something. Repair it or remove it quickly, because people stop trusting a test suite that is often red for no reason.

### Exercise

This function is hard to test: `def greeting(): return "Good morning" if datetime.now().hour < 12 else "Good day"`. Change it so that a test can check both answers and the border at 12, without a mock.

### Solution

```python
from datetime import datetime


def greeting(now=None):
    hour = (now or datetime.now()).hour
    return "Good morning" if hour < 12 else "Good day"


assert greeting(datetime(2026, 5, 4, 11, 59)) == "Good morning"
assert greeting(datetime(2026, 5, 4, 12, 0)) == "Good day"
print("ok")
```

Output:
```text
ok
```

Callers in production still write `greeting()`. The test controls the time, so it gives the same answer at every hour of the day.

### Key points

- A test asks for a fixture by naming it as a parameter, and it gets a fresh one.
- Pass the clock, the client and other outside things in as arguments.
- A fake is a small working replacement. A mock records calls and accepts anything, so use it with care.
- Patch a name where it is used, not where it was defined.
- Many small tests, fewer large ones, and no flaky ones.

### Questions

Question: How do you test a function that depends on the current time?
Answer: I let the function accept the time as an optional argument, and the default is the real clock. The test passes fixed values, also at the borders. If I cannot change the function, I patch the name that it uses.

Question: What is the difference between a fake and a mock?
Answer: A fake is a simple working version, such as a client that answers from a dict. A mock is an object that records how it was called and returns what I set, so the test can check the calls. Fakes make tests less tied to the inner steps.

Question: You patch mail.send, but the real function is still called. Why?
Answer: The module under test did from mail import send, so it has its own name for the function. The patch changed only the name in mail. I have to patch the name in the module that uses it, for example shop.send.

Question: A test passes alone but fails when all tests run. What do you suspect?
Answer: The tests share something: a global variable, a class attribute, a file, a cache or a database row that another test changed. I give each test its own data with fixtures and tmp_path, and I reset caches in a fixture.

## Logging and the debugger
When a program does the wrong thing, you need to see what it really does. There are two situations. In production, you can only read what the program wrote down. On your machine, you can stop it and look around.

### Logging instead of print

`print` has no level, no time and no off switch. The module `logging` has all of these.

```python
import logging
import sys

logging.basicConfig(
    level=logging.INFO,
    format="%(levelname)s %(name)s: %(message)s",
    stream=sys.stdout,
)
logger = logging.getLogger("shop.orders")


def pay(order_id, amount):
    logger.debug("details of %s", order_id)
    logger.info("paying order %s", order_id)
    try:
        return 100 / amount
    except ZeroDivisionError:
        logger.error("order %s has the amount %s", order_id, amount)
        return None


pay(7, 0)
```

Output:
```text
INFO shop.orders: paying order 7
ERROR shop.orders: order 7 has the amount 0
```

The levels are DEBUG, INFO, WARNING, ERROR and CRITICAL. With `level=logging.INFO`, DEBUG messages are dropped, so you can leave them in the code. In a real program the format also has `%(asctime)s`, and the messages go to the error stream or to a file.

- In each module, write `logger = logging.getLogger(__name__)`. The names form a tree with dots, so you can set `shop` to DEBUG and leave all libraries at WARNING.
- Configure logging **once**, in the start of the program. A library should never call `basicConfig`.
- Pass values as arguments, `logger.info("order %s", order_id)`, and not in an f-string. The text is built only if the message is really written, and tools can group messages by the fixed part.
- Inside `except`, `logger.exception("could not pay")` writes the message and the full traceback.
- Never log passwords, tokens or card numbers.

Write what a tired person needs at night: what was tried, with which id, and what went wrong.

### Stopping the program

Put `breakpoint()` on a line, and start the program. It stops there, and you get the debugger `pdb`.

| Command | Effect |
|---|---|
| `n` | run the next line, step over calls |
| `s` | step into a call |
| `r` | run until this function returns |
| `c` | continue to the next breakpoint |
| `p x`, `pp x` | show a value, or show it with nice formatting |
| `l`, `ll` | show the code around, or the whole function |
| `w`, `u`, `d` | where am I, go up to the caller, go down |
| `b 42`, `b 42, x > 5` | stop at line 42, or only if the condition holds |
| `q` | quit |

You can also type any expression. The command `u` is worth knowing: it takes you to the function that called this one, with all its names, so you can see where a wrong value came from.

`python -m pdb script.py` runs a script and stops when it crashes. `pytest --pdb` does it for a failing test. Editors have the same tools with buttons.

### A method for finding bugs

Guessing wastes hours. Work like this.

1. **Reproduce it.** Find the smallest input that shows the problem every time.
2. **Read the whole message**, and the traceback up to your own code.
3. **Say what you expected** and what happened instead, in one sentence.
4. **Halve the search area.** Check a value in the middle of the way. If it is right, the bug is later, otherwise it is earlier. Repeat.
5. **Change one thing** at a time, and see what it does.
6. **Repair the cause**, not the place where it showed, and add a test.

If it worked last week, `git bisect` halves the history in the same way and finds the change that broke it.

### Where to look first

- A value is `None`: a function has a branch without `return`, or `sort()` was assigned to a name.
- A change does nothing: another copy of the file runs. Print `module.__file__`.
- Data changes by itself: two names share one list, or a default argument is a list.
- It works alone and fails in the program: something runs in another order, or shares a global value.
- It hangs: press Ctrl and C, and the traceback shows where it waits. `python -X faulthandler` also helps with hard crashes.

### Exercise

This function should return the longest word, and gives `"a"` for `"a bbb cc"`. Find the bug by checking values, not by reading only: `best = ""`, then a loop `for word in text.split():` with `if len(word) > len(best): best = word` and, on the same level as the `if`, `return best`.

### Solution

```python
def longest(text, trace=False):
    best = ""
    for word in text.split():
        if len(word) > len(best):
            best = word
        if trace:
            print("saw", word, "best", best)
    return best


print(longest("a bbb cc", trace=True))
```

Output:
```text
saw a best a
saw bbb best bbb
saw cc best bbb
bbb
```

With the trace in the broken version, you see only one line, `saw a best a`. So the loop runs once. That leads straight to the `return` inside the loop, which must stand one level to the left.

### Key points

- Use a logger for each module, configure it once at the start, and pass values as arguments.
- `logger.exception` inside `except` also writes the traceback.
- `breakpoint()` stops the program. `n`, `s`, `c`, `p`, `u` and `w` are the commands you need most.
- Find the smallest failing input, then halve the search area.
- Repair the cause and add a test.

### Questions

Question: Why is logging better than print in a server?
Answer: Log messages have a level, a time and a source, and I can switch levels for each part without changing code. They can go to files or a central system. print has none of that and is easily lost.

Question: Why write logger.info("user %s", user_id) and not an f-string?
Answer: The text is put together only if the level is active, so switched-off debug messages cost little. Also, the fixed part stays the same for all calls, and tools can group and count messages by it.

Question: How do you approach a bug that you have never seen before?
Answer: I reproduce it with the smallest possible input and read the full error. Then I state what I expect and check values at points that halve the search area until I find the first wrong one. I repair that cause and add a test that failed before.

Question: What does breakpoint() do?
Answer: It stops the program at that line and opens a debugger, normally pdb. I can look at values, run line by line, step into calls and go up to the callers. The environment variable PYTHONBREAKPOINT=0 switches it off.

## Virtual environments, dependencies and project layout
Project A needs version 1 of a library, and project B needs version 2. If both use the same Python, one of them breaks. A **virtual environment** is a folder with its own set of packages, so that each project has what it needs.

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install requests
python -m pip list
deactivate
```

The first line creates the environment in the folder `.venv`. `activate` makes this terminal use it; on Windows the command is `.venv\Scripts\activate`. You can also skip that step and call `.venv/bin/python` directly, which is what scheduled jobs should do. The folder can be deleted and created again at any time, so never put it into git.

Write `python -m pip` and not only `pip`. Then you are sure to install for the Python that you are using. Many Linux systems refuse to install packages into the system Python, with the message "externally-managed-environment". They are right: the system's own tools depend on it.

### Describing the project

The file `pyproject.toml` is the standard place for the name, the dependencies and the settings of tools.

```toml
[build-system]
requires = ["setuptools>=77"]
build-backend = "setuptools.build_meta"

[project]
name = "trafficlog"
version = "0.1.0"
description = "Reports on web server logs"
requires-python = ">=3.12"
dependencies = ["requests>=2.32,<3"]

[project.optional-dependencies]
dev = ["pytest", "ruff", "mypy"]

[project.scripts]
trafficlog = "trafficlog.cli:main"

[tool.ruff]
line-length = 88
```

`python -m pip install -e ".[dev]"` installs your own project, its dependencies and the tools for development. The option `-e` means "editable": your changes work without installing again. `project.scripts` creates a command `trafficlog` that calls the function `main` in `trafficlog/cli.py`.

### Ranges and locks

`requests>=2.32,<3` is a **range**. It says what your code can work with. But a range gives different versions on different days, and the server could get a version that you never tested. So an application also needs a **lock file** with the exact version of every package, including the packages of your packages.

The simple way is `python -m pip freeze > requirements.txt` in a clean environment. Tools such as pip-tools, Poetry and uv create better lock files, with a checksum for each file, and update them on request. Commit the lock file. A **library** that others install publishes only ranges, because exact versions would clash with the other packages of its users.

Many projects number their versions as major.minor.patch. A new major version may break your code, a minor one adds features, and a patch repairs something. It is a promise and not a guarantee, so run your tests after each update.

> Check the name before you install a package. Attackers publish packages with names that look like popular ones, and a package can run code while it is installed. `pip-audit` lists known security problems in your packages.

### A layout that works

```text
trafficlog/
    pyproject.toml
    README.md
    src/
        trafficlog/
            __init__.py
            parsing.py
            report.py
            cli.py
    tests/
        test_parsing.py
        test_report.py
```

The folder `src` has a purpose. Without it, Python finds your package in the current folder, even when it is not installed properly, and tests pass on your machine and fail for users. With `src`, the tests use the installed package.

Settings that differ between machines, such as a database address, come from environment variables. Secrets never go into git.

### Tools that check the code

- A **formatter**, such as Ruff or Black, writes all code in one style. Nobody has to discuss spaces again.
- A **linter**, such as Ruff, finds unused imports, unknown names and typical mistakes such as a list as a default argument.
- A **type checker**, mypy or pyright, checks the hints.

Run them together with the tests on a server after every push. This is called **continuous integration**. What is checked by a machine does not have to be found by a colleague.

To share a package, build it with `python -m build`. It creates a **wheel**, a file that can be installed without running a build step. For an application, a container image with the locked packages is the usual form.

### Exercise

A colleague sends you a project with one file `requirements.txt` that says only `flask` and `pandas`. It worked in March and fails in December. Explain why, and list the steps to make it reliable.

### Solution

Without versions, pip installs the newest packages on each day. In December there were newer versions, and one of them no longer fits the code. Steps:

1. Create a new environment and install the versions from March. `python -m pip install "pandas<3"` and similar limits help to find them.
2. Run the tests until everything works.
3. Write ranges for `flask` and `pandas` into `pyproject.toml`, and create a lock file with exact versions of all packages.
4. Install from the lock file on every machine, and update it on purpose, with a test run each time.

### Key points

- Each project gets its own virtual environment, and it is never committed.
- `python -m pip` installs for exactly the Python that you name.
- `pyproject.toml` has ranges of versions, and a lock file has exact ones. Applications commit the lock file.
- The `src` layout makes tests use the installed package.
- Formatter, linter, type checker and tests run on every push.

### Questions

Question: What problem does a virtual environment solve?
Answer: It gives each project its own packages, so different projects can use different versions, and the Python of the system stays untouched. It is only a folder, so I can delete it and build it again from the list of dependencies.

Question: What is the difference between a dependency range and a lock file?
Answer: A range says which versions the code should work with. A lock file lists the exact version of every package, also the indirect ones, so every machine installs the same set. Applications use both, and libraries publish only ranges.

Question: Why use a src folder?
Answer: Without it, the package can be imported from the current folder even if it was never installed or files are missing from the build. With src, tests run against the installed package, so such mistakes show up early.

Question: pip install worked, but the program says ModuleNotFoundError. What happened?
Answer: pip belonged to another Python than the one that runs the program. I use python -m pip with the same interpreter and check that the right environment is active, for example by printing sys.executable.
