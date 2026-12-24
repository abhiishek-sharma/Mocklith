---
title: Built-in helpers, patching and marks
level: intermediate
---

## Files, printed output and logs
Many functions have no return value that you could check. They write a file, print a line or log a message. pytest has fixtures that catch these effects, so you do not have to build anything yourself.

### Files with tmp_path

`tmp_path` is a new, empty folder for each test, as a `pathlib.Path`.

```python
# test_report.py
import csv


def write_report(path, rows):
    with path.open("w", newline="") as file:
        writer = csv.writer(file)
        writer.writerow(["item", "amount"])
        writer.writerows(rows)


def test_report_has_header_and_rows(tmp_path):
    target = tmp_path / "report.csv"

    write_report(target, [("pen", 2)])

    assert target.read_text().splitlines() == ["item,amount", "pen,2"]
```

This works only because the function takes the path as a parameter. If the path is fixed inside the function, change the function first.

pytest keeps the folders of the last three runs, in a place such as `/tmp/pytest-of-ana/pytest-12/`. After a failure you can look at the real file there. The path is in the report, because it is one of the values in the failed line.

### Printed text with capsys

```python
# test_greeting.py
import sys


def greet(name):
    if not name:
        print("name is missing", file=sys.stderr)
        return 2
    print(f"Hello, {name}")
    return 0


def test_greeting(capsys):
    assert greet("Ana") == 0
    captured = capsys.readouterr()
    assert captured.out == "Hello, Ana\n"
    assert captured.err == ""


def test_missing_name(capsys):
    assert greet("") == 2
    assert "missing" in capsys.readouterr().err
```

`readouterr()` returns everything that was printed since the last call and empties the memory. So call it once and keep the result, as in the first test. `capsys` sees what goes through Python's `sys.stdout`. Output of a started program or a C library goes directly to the operating system. For that there is `capfd`, which works in the same way at a lower level.

### Log messages with caplog

```python
# test_payment.py
import logging

logger = logging.getLogger("shop")


def charge(amount, limit=100):
    if amount > limit:
        logger.warning("charge refused: %s", amount)
        return False
    logger.info("charged %s", amount)
    return True


def test_refused_charge_is_logged(caplog):
    assert not charge(500)
    assert caplog.messages == ["charge refused: 500"]
    assert caplog.records[0].levelname == "WARNING"


def test_info_needs_a_level(caplog):
    with caplog.at_level(logging.INFO, logger="shop"):
        charge(50)
    assert "charged 50" in caplog.messages
```

The second test shows a frequent surprise. Python's logging ignores everything below `WARNING` unless somebody sets another level. Without `at_level`, the list would be empty. `caplog.records` contains the complete records, so you can check the level, the name of the logger or extra fields.

Check a log message only if somebody relies on it, for example an alarm that searches for this text. Otherwise the test breaks with each new wording.

> If `caplog` stays empty although the message appears elsewhere, look for a logger with `propagate = False`. The handler of `caplog` sits at the root logger, and such a logger does not pass its records on.

### Command line programs

If your program has a function `main(argv)`, call it directly with a list of arguments. That is fast, and `capsys` sees the output:

```python
# test_cli.py
import argparse

import pytest


def main(argv):
    parser = argparse.ArgumentParser(prog="add")
    parser.add_argument("numbers", type=int, nargs="+")
    print(sum(parser.parse_args(argv).numbers))
    return 0


def test_sum(capsys):
    assert main(["2", "3"]) == 0
    assert capsys.readouterr().out == "5\n"


def test_wrong_input(capsys):
    with pytest.raises(SystemExit) as stop:
        main(["two"])
    assert stop.value.code == 2
    assert "invalid int value" in capsys.readouterr().err
```

`argparse` ends the program on wrong input by raising `SystemExit`, and a test can catch this like any other error. One more test may start the real program with `subprocess.run`, to see that the installed command works at all.

### Exercise

`backup(source, target_folder)` copies a file into a folder and prints `copied notes.txt`. Write the function and a test for the content of the copy and for the message.

### Solution

```python
# test_backup.py
import shutil


def backup(source, target_folder):
    target_folder.mkdir(exist_ok=True)
    shutil.copy(source, target_folder / source.name)
    print(f"copied {source.name}")


def test_backup_copies_and_reports(tmp_path, capsys):
    source = tmp_path / "notes.txt"
    source.write_text("milk")

    backup(source, tmp_path / "backup")

    assert (tmp_path / "backup" / "notes.txt").read_text() == "milk"
    assert capsys.readouterr().out == "copied notes.txt\n"
```

Source and target are both inside `tmp_path`, so the test leaves nothing behind and can run next to others.

### Key points

- `tmp_path` gives each test its own empty folder, so pass paths into your functions.
- `capsys.readouterr()` returns the printed text and empties the memory.
- `caplog` catches log records, but messages below WARNING need `at_level`.
- Test a command line program by calling `main(argv)`, plus one test of the real command.

### Questions

Question: How do you test a function that writes a file?
Answer: I pass the path as a parameter and use tmp_path, which is a new empty folder for each test. Then I read the file and compare its content. Tests cannot disturb each other, and nothing stays in the project folder.

Question: A test with caplog finds no messages, although the code logs with logger.info. Why?
Answer: The default level is WARNING, so info messages are dropped before anybody sees them. I set the level in the test with caplog.at_level(logging.INFO). Another possible reason is a logger with propagate set to False.

Question: What is the difference between capsys and capfd?
Answer: capsys replaces sys.stdout and sys.stderr of Python, so it catches normal print calls. capfd works on the file descriptors of the process and also catches the output of child programs and C libraries.

Question: How do you test a command line tool?
Answer: I give it a main function that takes the arguments as a list and returns the exit code. Tests call it directly and check the code, the output with capsys and the files in tmp_path. In addition, one test starts the installed command in a separate process.

## Monkeypatch and mock
Code depends on things that a test cannot allow: an environment variable, the current time, a call that sends mail. If you can pass them in as parameters, do that. If you cannot, you must replace them for the length of a test and put them back. The fixture `monkeypatch` does this, and it never forgets the second part.

### The methods

| Call | Effect until the end of the test |
|---|---|
| `monkeypatch.setattr(obj, "name", value)` | replaces an attribute or function |
| `monkeypatch.setitem(mapping, key, value)` | changes an entry of a dictionary |
| `monkeypatch.setenv("NAME", "text")` | sets an environment variable |
| `monkeypatch.delenv("NAME", raising=False)` | removes it, also if it is not there |
| `monkeypatch.chdir(path)` | changes the current folder |
| `monkeypatch.syspath_prepend(path)` | adds a folder to the import path |

```python
# test_settings.py
import os


def page_size():
    return int(os.environ.get("PAGE_SIZE", "20"))


def test_default(monkeypatch):
    monkeypatch.delenv("PAGE_SIZE", raising=False)
    assert page_size() == 20


def test_from_environment(monkeypatch):
    monkeypatch.setenv("PAGE_SIZE", "50")
    assert page_size() == 50
```

The first test also removes the variable on purpose. Without this line it would fail on the computer of a colleague who has `PAGE_SIZE` set.

### Where to patch

This is the mistake that everybody makes once. The rule: replace the name in the module that **uses** it.

```python
# mailer.py
def send(to, subject):
    raise RuntimeError("a real mail would go out")
```

```python
# shop.py
from mailer import send


def confirm(order):
    send(order["email"], "Thank you")
    return "confirmed"
```

```python
# test_shop.py
import shop


def test_confirm_sends_one_mail(monkeypatch):
    sent = []
    monkeypatch.setattr(shop, "send", lambda to, subject: sent.append(to))

    assert shop.confirm({"email": "ana@example.com"}) == "confirmed"

    assert sent == ["ana@example.com"]
```

`from mailer import send` gives the module `shop` its own name `send`. If you patch `mailer.send`, the module `mailer` gets a new function, but `shop.send` still points to the old one. If `shop.py` said `import mailer` and called `mailer.send(...)`, you would patch `mailer.send`, because then the name is looked up there at each call.

### Together with unittest.mock

`monkeypatch` replaces things, and `unittest.mock` creates objects that record their calls. They work well together:

```python
# test_retry.py
from unittest.mock import Mock

import pytest


def fetch(client, tries=3):
    for attempt in range(1, tries + 1):
        try:
            return client.get("/rates")
        except TimeoutError:
            if attempt == tries:
                raise


def test_second_try_succeeds():
    client = Mock()
    client.get.side_effect = [TimeoutError(), {"EUR": 1}]

    assert fetch(client) == {"EUR": 1}
    assert client.get.call_count == 2


def test_gives_up():
    client = Mock()
    client.get.side_effect = TimeoutError()

    with pytest.raises(TimeoutError):
        fetch(client, tries=2)
    assert client.get.call_count == 2
```

`side_effect` with a list gives one item for each call, and an exception in the list is raised. The plugin `pytest-mock` offers the same objects as a fixture named `mocker`, for example `mocker.patch("shop.send")`, and undoes the patches after the test.

A plain `Mock` accepts any method and any arguments. Use `unittest.mock.create_autospec(Client)` to get one that knows the real methods and their parameters, so that a renamed method breaks the test.

### Time

A function that calls `datetime.now()` cannot be patched easily, because attributes of built-in types are fixed. The simplest cure is a parameter: `def is_open(now=None)`, with `now = now or datetime.now()` inside. If you cannot change the code, replace the name `datetime` in the module that uses it, or use a library that freezes the clock.

### When patching is a smell

If one test needs four patches, it knows too much about the inside. Each patch ties the test to an import line, and moving a function to another file breaks it although nothing has changed for users. Pass dependencies in as arguments, and patch only at the outer border.

### Exercise

`weather.py` contains `import requests` and `def is_cold(city): return requests.get(url(city)).json()["temp"] < 5`. Which name do you patch, and how does the replacement look?

### Solution

The module looks up `requests.get` through the module object, so patch `weather.requests.get`:

```python
def test_is_cold(monkeypatch):
    answer = Mock()
    answer.json.return_value = {"temp": 4}
    monkeypatch.setattr(weather.requests, "get", lambda url: answer)
    assert weather.is_cold("Oslo")
```

This changes `get` for the whole library until the test ends, and `monkeypatch` puts it back. It would be cleaner to split the function: one part fetches the temperature, and `is_cold(temperature)` decides. The second part then needs no patch at all.

### Key points

- `monkeypatch` changes attributes, dictionaries and environment variables and restores them after the test.
- Patch the name in the module that uses it.
- `Mock` records calls, `side_effect` raises errors or returns a series, and autospec keeps mocks honest.
- Many patches in one test are a sign that dependencies should be passed in.

### Questions

Question: You patch mailer.send, but the function in shop.py still sends real mail. What is the likely reason?
Answer: shop.py contains from mailer import send, so it holds its own reference to the function. The patch must replace shop.send, because that is the name which its code looks up. If the module used import mailer and mailer.send, patching mailer.send would work.

Question: Why use monkeypatch instead of simply assigning a new value in the test?
Answer: An assignment stays after the test and influences all later ones, above all when the test fails before the line that restores it. monkeypatch remembers the old value and always puts it back. It also handles values that did not exist before.

Question: What is the difference between monkeypatch and unittest.mock?
Answer: monkeypatch replaces something for the duration of a test. unittest.mock creates objects that accept calls, record them and return prepared answers, and its patch function can replace things too. I often use both: monkeypatch to put a Mock in place.

Question: How do you test code that calls datetime.now()?
Answer: Best with a parameter or a clock object, so that the test passes in a fixed time. Otherwise I replace the name datetime in the module under test or use a library that freezes time. datetime.now itself cannot be set, because built-in types do not allow it.

## Marks and configuration
Some tests are slow, some run only on Linux, and one is broken because of a known bug. A **mark** attaches such information to a test, and pytest or you can act on it. The settings for all this belong in one file, so that everyone gets the same behavior.

### Skip and expected failure

```python
# test_marks.py
import sys

import pytest


@pytest.mark.skipif(sys.platform == "win32", reason="needs a Unix socket")
def test_socket_path():
    assert "/run/app.sock".startswith("/")


@pytest.mark.xfail(reason="bug 412: rounding of half cents", strict=True)
def test_half_cent():
    assert round(2.675, 2) == 2.68


def test_needs_optional_package():
    pytest.importorskip("a_package_that_is_missing")
```

- `skip` and `skipif` do not run the test. Use them when it **cannot** work here, for example on this system.
- `xfail` runs the test and expects it to fail. Use it for a known bug. The report shows an `x` and the suite stays green.
- `importorskip` skips if a package is missing.

With `strict=True`, an `xfail` test that suddenly **passes** is reported as a failure: `[XPASS(strict)]`. That is what you want. The bug is gone, so remove the mark, and from now on the test protects the repair. Without `strict`, the mark stays for years and nobody notices.

`pytest -ra` prints the reason of each skipped and expected failure at the end. Read this list once in a while. Skipped tests like to be forgotten.

### Your own marks

```python
# test_groups.py
import pytest

pytestmark = pytest.mark.reports


@pytest.mark.slow
def test_full_year():
    assert sum(range(366)) == 66795


def test_one_day():
    assert sum([1]) == 1
```

`pytestmark` marks all tests in the file. Now `pytest -m "not slow"` is for daily work, and the build server runs everything. `-m "reports and slow"` combines marks.

If you write `@pytest.mark.slwo`, Python accepts it, and the test silently leaves the group. So register your marks and be strict about it. An unknown mark is then an error that stops the run.

### The configuration file

```toml
[tool.pytest]
minversion = "9.0"
testpaths = ["tests"]
strict = true
addopts = ["-ra"]
markers = [
    "slow: takes more than a second",
    "reports: tests of the report module",
]
filterwarnings = [
    "error",
    "ignore:old call:DeprecationWarning:some_library",
]
```

This stands in `pyproject.toml`. pytest looks for it in the folder where you start and above, and the folder in which it is found becomes the **rootdir**, which is printed at the start of each run.

- `strict = true` turns on all strict options at once: unknown marks and unknown settings are errors, and `xfail` is strict. In versions before 9, write `addopts = "--strict-markers --strict-config"` and `xfail_strict = true` under `[tool.pytest.ini_options]`. There `addopts` may be one text. Under `[tool.pytest]` it must be a list.
- `addopts` are options that are added to every call. Keep them few. An option such as `-x` here surprises everybody who wants to see all failures.
- `filterwarnings = ["error"]` turns every warning into a failure. You then learn about old calls long before a library removes them. Add exceptions for warnings that you cannot repair.

A setting for a single run can be overridden on the command line: `pytest -o strict=false`.

### Marks that carry data

A mark can have arguments, and a fixture can read them:

```python
# test_rows.py
import pytest


@pytest.fixture
def table(request):
    mark = request.node.get_closest_marker("rows")
    return list(range(mark.args[0] if mark else 1))


@pytest.mark.rows(5)
def test_five(table):
    assert len(table) == 5


def test_default(table):
    assert len(table) == 1
```

"Closest" means that a mark at the function wins over one at the class or the file.

### Exercise

Your suite has 600 tests. 20 of them need a real browser and take most of the time. Developers should be able to leave them out easily, the build server must run them, and a typing error in the mark must not go unnoticed. What do you configure?

### Solution

1. Register the mark: `markers = ["browser: needs a real browser"]`, and set `strict = true`.
2. Mark all tests of that folder at once with `pytestmark = pytest.mark.browser` at the top of each file.
3. Developers run `pytest -m "not browser"`. The build runs `pytest`.
4. Do not put `-m "not browser"` into `addopts`. The build server would leave the tests out as well, and nobody would notice that they never run.

### Key points

- `skip` means that it cannot run here, and `xfail` means that it is known to fail.
- Strict `xfail` tells you when a bug is fixed.
- Register your marks and turn on strict mode, so that a typing error is an error.
- Keep the configuration in `pyproject.toml` and `addopts` short.

### Questions

Question: What is the difference between skip and xfail?
Answer: A skipped test does not run, because it makes no sense in this environment, for example on another operating system. An xfail test runs and is expected to fail because of a known bug. With strict mode, an unexpected pass is reported as a failure, so the mark is removed when the bug is fixed.

Question: How do you keep slow tests out of the daily run but in the build?
Answer: I mark them, for example with @pytest.mark.slow, register the mark, and run pytest -m "not slow" locally. The build runs without the filter. Strict markers make sure that a misspelled mark is an error and not a test that quietly leaves the group.

Question: What do you put into the pytest section of pyproject.toml?
Answer: The test folder, the registered marks, strict mode, a few helpful default options such as -ra, and warning filters that turn warnings into errors. Then every developer and the build server use the same settings.

Question: Your tests pass with many deprecation warnings. What do you do with them?
Answer: I set filterwarnings to error, so that new warnings fail the run, and repair the calls in our code. For warnings that come from a library I add a narrow ignore rule and check for an update. Otherwise the next upgrade breaks many things at once.
