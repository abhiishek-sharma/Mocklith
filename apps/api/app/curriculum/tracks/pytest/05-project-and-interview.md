---
title: Project and interview preparation
level: advanced
---

## Project: a complete suite for a small tool
You now build the tests for a small command line program from the first file to the build server. The tool keeps a list of expenses. `spend add 12.50 food lunch` stores one, and `spend report` prints the sum for each category.

### The program

```python
# spend.py
import json
import re
from collections import Counter


class InputError(Exception):
    """The user typed something that we cannot use."""


def to_cents(text):
    match = re.fullmatch(r"(\d+)(?:\.(\d{1,2}))?", text)
    if not match:
        raise InputError(f"not an amount: {text!r}")
    euros, cents = match.groups()
    return int(euros) * 100 + int((cents or "0").ljust(2, "0"))


def report(rows):
    sums = Counter()
    for row in rows:
        sums[row["category"]] += row["cents"]
    return [
        f"{name:<10}{cents / 100:>8.2f}"
        for name, cents in sorted(sums.items(), key=lambda x: (-x[1], x[0]))
    ]


def load(path):
    return json.loads(path.read_text()) if path.exists() else []


def main(argv, path):
    try:
        match argv:
            case ["add", amount, category, *words]:
                row = {"cents": to_cents(amount), "category": category}
                rows = [*load(path), {**row, "note": " ".join(words)}]
                path.write_text(json.dumps(rows))
            case ["report"]:
                print("\n".join(report(load(path))) or "nothing yet")
            case _:
                raise InputError("use: add AMOUNT CATEGORY [NOTE] | report")
    except InputError as error:
        print(error)
        return 2
    return 0
```

The design already helps. `to_cents` and `report` are pure functions. `main` receives the arguments and the path, so a test can supply both.

### Step 1: the rules as tables

```python
# test_rules.py
import pytest

from spend import InputError, report, to_cents


@pytest.mark.parametrize(
    "text, cents",
    [
        pytest.param("12", 1200, id="whole"),
        pytest.param("12.50", 1250, id="two digits"),
        pytest.param("12.5", 1250, id="one digit means tens of cents"),
        pytest.param("0.05", 5, id="leading zero"),
    ],
)
def test_amount(text, cents):
    assert to_cents(text) == cents


@pytest.mark.parametrize("text", ["", "-1", "1,50", "1.505", "abc", ".5"])
def test_wrong_amount(text):
    with pytest.raises(InputError, match="amount"):
        to_cents(text)


def test_report_sums_and_sorts():
    rows = [
        {"category": "food", "cents": 500},
        {"category": "rent", "cents": 90000},
        {"category": "food", "cents": 250},
        {"category": "book", "cents": 750},
    ]
    assert [line.split() for line in report(rows)] == [
        ["rent", "900.00"],
        ["book", "7.50"],
        ["food", "7.50"],
    ]
```

The case `12.5` is the interesting one. A simple program would read it as 12 euros and 5 cents. In the report test, `food` consists of two rows, and `book` has the same sum, so the test also covers the sorting of equal amounts. `split()` makes the check independent of the width of the columns.

### Step 2: a fixture that speaks the language of the tool

Every test of `main` needs a file and the printed text. A factory fixture hides both:

```python
# conftest.py
from types import SimpleNamespace

import pytest

from spend import main


@pytest.fixture
def spend(tmp_path, capsys):
    path = tmp_path / "expenses.json"

    def run(*argv):
        code = main(list(argv), path)
        return SimpleNamespace(code=code, out=capsys.readouterr().out)

    run.path = path
    return run
```

```python
# test_program.py
def test_added_expenses_appear_in_the_report(spend):
    assert spend("add", "12.50", "food", "lunch").code == 0
    assert spend("add", "2", "food").code == 0

    assert spend("report").out.split() == ["food", "14.50"]


def test_report_without_data(spend):
    assert spend("report").out == "nothing yet\n"


def test_wrong_input_changes_nothing(spend):
    spend("add", "5", "food")
    before = spend.path.read_text()

    result = spend("add", "five", "food")

    assert result.code == 2
    assert "five" in result.out
    assert spend.path.read_text() == before


def test_unknown_command_shows_help(spend):
    result = spend("delete", "everything")
    assert (result.code, "add AMOUNT" in result.out) == (2, True)
```

These tests read like the use of the tool. They do not repeat the cases for amounts, because step 1 has them.

### Step 3: configuration and build

```toml
[tool.pytest]
testpaths = ["tests"]
pythonpath = ["src"]
strict = true
addopts = ["-ra"]
filterwarnings = ["error"]
```

Move the program to `src` and the tests to `tests`. The build runs `pytest --cov=spend --cov-branch`. Look at the missing lines once. Then break the program in three places, for example by removing the sorting, by changing `ljust` to `rjust`, and by writing the file before the check. Each time at least one test must turn red. If one does not, you have found a gap that coverage would not show.

### What is still missing

What happens when the program is stopped in the middle of `write_text`? The file could be cut off, and all expenses would be lost. A safer version writes to a second file and then renames it. The test for it replaces `write_text` with a function that raises an error in the middle, and checks that the old data is still there. Two parallel calls are another gap: both read, both write, and one entry disappears. Decide whether this matters for a personal tool, and write the decision down.

### Exercise

Add a command `undo` that removes the last expense and says `nothing to undo` with code 2 for an empty list. Write only the tests.

### Solution

```python
def test_undo_removes_only_the_last(spend):
    spend("add", "5", "food")
    spend("add", "9", "book")

    assert spend("undo").code == 0

    assert spend("report").out.split() == ["food", "5.00"]


def test_undo_without_data(spend):
    result = spend("undo")
    assert (result.code, result.out) == (2, "nothing to undo\n")
```

Two different entries are needed. With one entry, a program that deletes everything would pass as well.

### Key points

- Pure rules are tested in tables, and the program around them with a few whole runs.
- A factory fixture gives the tests a small language of their own.
- After wrong input, check also that nothing was changed.
- Break the code on purpose to see whether the suite notices.

### Questions

Question: How would you test a command line program with pytest?
Answer: I separate the rules into functions and test these with parametrize. The main function takes the arguments and the paths as parameters, so tests call it directly and check the exit code, the output through capsys and the files in tmp_path. A single test starts the installed command.

Question: How do you find out whether a suite with full coverage is really good?
Answer: I break the code on purpose in important places, by hand or with a mutation testing tool, and see whether a test fails. If the suite stays green, a check is missing, although the line was covered.

Question: What do you check after a refused command besides the error message?
Answer: That the stored data has not changed. A program can print the right error and still have saved half of the change. I compare the file or the table before and after the call.

## Interview preparation for pytest
Interviews about pytest are rarely about lists of options. The interviewer wants to know whether you have worked with a real suite. The questions circle around four topics: fixtures, isolation, patching and speed. This lesson shows typical tasks and the points that good candidates mention.

### Explain a run in one minute

"pytest collects test files by name, imports them with rewritten asserts and creates an item for each test and case. For each item it creates the fixtures that the test names, from wide to narrow scope, runs the test and cleans up in reverse order. The exit code tells the build server the result." If you can say this freely, half of the questions answer themselves.

### Find the fault

Interviewers like to show a small test and ask what is wrong. Try each one before you read on.

```python
# 1
def test_discount():
    for price, expected in [(100, 90), (50, 45), (0, 0)]:
        assert discount(price) == expected


# 2
@pytest.fixture(scope="session")
def users():
    return []


# 3
def test_error():
    with pytest.raises(Exception):
        parse("x")


# 4
def test_config():
    os.environ["MODE"] = "test"
    assert read_mode() == "test"


# 5
def test_price():
    assert (price(3) == 6, "price is wrong")
```

1. The loop stops at the first failure and does not say which case it was. Use `parametrize`.
2. A list that everybody can change lives for the whole session, so tests influence each other. Use the function scope, or return a tuple.
3. Any mistake fulfills `Exception`, even a misspelled function name. Name the exact type and check part of the message.
4. The variable stays set after the test. Use `monkeypatch.setenv`.
5. A tuple is always true, so the test can never fail. Remove the parentheses.

### Compare

| Question | Short answer |
|---|---|
| Fixture or helper function? | Fixture if there is a cleanup, a scope or other fixtures, otherwise a function |
| `parametrize` or fixture with `params`? | `parametrize` for the data of one test, `params` to run many tests against several setups |
| `skip` or `xfail`? | Cannot run here, or known to fail |
| `monkeypatch` or a parameter? | A parameter if you can change the code |
| `conftest.py` or a plugin? | One project, or several |
| `-k` or `-m`? | By name, or by mark |

### A longer question

"We have 2000 tests in 25 minutes. Some fail at random. How do you proceed?" A good answer has an order. First **measure**: `--durations` shows whether setup or calls are slow, and the history of the build shows which tests are unstable. Then **isolation**, because parallel running would make hidden links worse: random order, a transaction for each test, `monkeypatch` instead of assignments, own data. Then the **slow fixtures**: create the database once, reset it cheaply. Then **parallel** with xdist and one database per worker. Finally a **rule**: new tests over one second need the mark `slow` and a reason. Name numbers that you would watch, such as the minutes per run and the failures without a cause per week.

### Exercise

Write, without looking anything up, a fixture `db` that opens an SQLite database in memory, creates a table `task(title TEXT, done INTEGER)`, gives the connection to the test and closes it afterward. Then a test that a function `open_tasks(db)` returns only the titles that are not done.

### Solution

```python
# test_tasks.py
import sqlite3

import pytest


@pytest.fixture
def db():
    connection = sqlite3.connect(":memory:")
    connection.execute("CREATE TABLE task (title TEXT, done INTEGER)")
    yield connection
    connection.close()


def open_tasks(db):
    rows = db.execute("SELECT title FROM task WHERE done = 0 ORDER BY title")
    return [title for (title,) in rows]


def test_open_tasks_skips_finished_ones(db):
    tasks = [("wash", 0), ("cook", 1), ("buy milk", 0)]
    db.executemany("INSERT INTO task VALUES (?, ?)", tasks)

    assert open_tasks(db) == ["buy milk", "wash"]
```

While you write, say why the finished task is there (it must not appear) and why the rows are not in order (to notice a missing `ORDER BY`). That explanation is what the interviewer is waiting for.

### Key points

- Be able to describe collection, fixtures, run and cleanup in one minute.
- Know the five classic faults: loop, shared mutable state, broad exception, changed environment, tuple in assert.
- Explain choices by reasons, not by habit.
- For slow and unstable suites: measure, isolate, repair fixtures, then run in parallel.

### Questions

Question: In which order does pytest create and clean up fixtures?
Answer: Fixtures with a wider scope are created before narrower ones, autouse fixtures come first within their scope, and each fixture comes after those it depends on. The cleanup runs in the reverse order. So a transaction ends before its connection is closed.

Question: A test needs a user, a paid order and a running server. How do you organize this?
Answer: Three fixtures, each with one job. The server has session scope because it is slow. The user and the order have function scope and use the server or the database fixture. If tests need variants, I offer make_user and make_order as factories.

Question: How do you make sure that no test sends real requests to the internet?
Answer: With an autouse fixture in the top conftest.py that replaces the connect method of sockets by a function that raises an error, with an exception for local addresses if the tests need a database. In addition, the build can run without access to the network.

Question: Two developers disagree: one wants many small fixtures in conftest.py, the other wants everything visible in each test. What is your view?
Answer: Both have a point. Shared, slow or boring setup belongs in fixtures with clear names. The values that explain the expected result belong in the test. A factory fixture joins both: the setup is hidden, but the test says make_order(total=0).

Question: How do you debug a test that fails only on the build server?
Answer: I compare the environment first: Python version, installed versions, time zone, locale, variables, number of processes and order of the tests. Then I run the same command locally, with the same seed and the same number of workers, ideally in the same container image. More output, such as -l and the captured log, goes into the build until the difference is visible.
