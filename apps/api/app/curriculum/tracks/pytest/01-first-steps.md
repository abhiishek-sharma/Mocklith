---
title: First steps
level: basic
---

## Your first pytest project
A test is a small program that runs your code and checks the result by itself. Python comes with a test tool, `unittest`, but it asks for classes and special methods such as `assertEqual`. pytest needs less: a plain function and a plain `assert`. That is why most Python projects use it, also those that began with `unittest`.

### Installing it

Install pytest in the virtual environment of your project, not for the whole computer. Every project then has its own version.

```bash
python -m venv .venv
source .venv/bin/activate
python -m pip install pytest
pytest --version
```

On Windows, activate with `.venv\Scripts\activate`.

### Code and test

Here is a function in one file and its tests in another. Put both files in one folder.

```python
# prices.py
def with_discount(price, percent):
    return price - price * percent // 100
```

```python
# test_prices.py
from prices import with_discount


def test_ten_percent():
    assert with_discount(200, 10) == 180


def test_no_discount():
    assert with_discount(200, 0) == 200
```

Run it from this folder with `pytest`. The report:

```text
============================= test session starts ==============================
platform linux -- Python 3.13.18, pytest-9.2.0, pluggy-1.7.0
rootdir: /work/shop
collected 2 items

test_prices.py ..                                                        [100%]

============================== 2 passed in 0.01s ===============================
```

"Collected" means found. Each dot is a passed test. If the condition behind `assert` is false, the test fails, and you see an `F` and an explanation.

### How pytest finds tests

This is called **discovery**, and it goes by names:

- files named `test_*.py` or `*_test.py`
- in them, functions whose names start with `test`
- classes whose names start with `Test` and that have no `__init__` method, and in them methods that start with `test`

Everything else is ignored **without a warning** (only a `Test` class with `__init__` gets one). A file `tests_prices.py` or a function `check_discount` is never run. So look at the number of collected tests. If you expected ten and see nine, compare the names. `pytest --collect-only -q` prints the list of what was found.

Classes are optional. Use one to group tests that belong together. pytest creates a new object for each test, so tests in a class cannot share data through `self`.

### A layout for real projects

For more than a few files, keep code and tests apart:

```text
shop/
  pyproject.toml
  src/
    shop/
      __init__.py
      prices.py
  tests/
    test_prices.py
    test_orders.py
```

Then Python has to find the package `shop` from the tests. The usual way is to install your own project in **editable** mode: `python -m pip install -e .`. Python then uses the files in `src` directly, and changes are visible at once. The other way is one line of configuration:

```toml
[tool.pytest]
testpaths = ["tests"]
pythonpath = ["src"]
```

`testpaths` says where to look when you give no path. `pythonpath` adds a folder to the import path. The section `[tool.pytest]` exists since pytest 9. Older versions use `[tool.pytest.ini_options]`, which still works, so you will meet both.

> `ModuleNotFoundError` for your own package is the most common problem on the first day. Install the project in editable mode, or set `pythonpath`. Do not change `sys.path` in test files.

Another difference helps here: `python -m pytest` adds the current folder to the import path, while the bare command `pytest` does not. If one works and the other does not, this is the reason.

### Exercise

Write a file `slug.py` with a function `slug(title)` that turns `"My First Post"` into `"my-first-post"`, and a file `test_slug.py` with two tests: this example, and a title with spaces at both ends.

### Solution

```python
# slug.py
def slug(title):
    return "-".join(title.lower().split())
```

```python
# test_slug.py
from slug import slug


def test_words_are_joined_with_hyphens():
    assert slug("My First Post") == "my-first-post"


def test_outer_spaces_are_ignored():
    assert slug("  Hello  ") == "hello"
```

`pytest` reports `2 passed`. `split()` without an argument drops all extra spaces, so the second test needs no additional code. Replace `split()` with `split(" ")` for a moment and see it fail.

### Key points

- A test is a function whose name starts with `test`, in a file named `test_*.py`, with a plain `assert`.
- Names that do not match are ignored without a warning, so watch the number of collected tests.
- Keep code in `src` and tests in `tests`, and install the project in editable mode.
- `python -m pytest` adds the current folder to the import path, and `pytest` alone does not.

### Questions

Question: You wrote a new test, but pytest does not run it and shows no error. What do you check first?
Answer: The names. The file must match test_*.py or *_test.py, the function must start with test and a class with Test, and the class must not have an __init__ method. I would run pytest --collect-only to see what was found.

Question: Why do many projects prefer pytest to unittest?
Answer: Tests are plain functions with plain assert, and a failure still shows the values on both sides. Fixtures replace setup methods and can be combined, one test can run with many inputs, and there are many plugins. pytest also runs existing unittest classes, so a project can move step by step.

Question: Your tests fail with ModuleNotFoundError for your own package. What is the cleanest solution?
Answer: Install the project in editable mode with pip install -e ., so that it can be imported like any other package. Setting pythonpath in the configuration works as well. Changing sys.path inside test files is fragile, because it depends on where the tests are started.

## Asserts and failure reports
A test tool shows its quality when something fails. pytest looks at your `assert` line, finds out which values were in it and prints them. If you can read this report well, you often know the cause without a debugger.

### Reading a failure

```python
# test_names.py
def names(users):
    return [user["name"] for user in users]


def test_names():
    users = [{"name": "Ana"}, {"name": "Bo"}]
    assert names(users) == ["Ana", "Cy"]


def test_total():
    actual = {"pen": 2, "ink": 6}
    assert actual == {"pen": 2, "ink": 5, "tax": 1}
```

The middle of the report:

```text
__________________________________ test_names __________________________________

    def test_names():
        users = [{"name": "Ana"}, {"name": "Bo"}]
>       assert names(users) == ["Ana", "Cy"]
E       AssertionError: assert ['Ana', 'Bo'] == ['Ana', 'Cy']
E         
E         At index 1 diff: 'Bo' != 'Cy'
E         Use -v to get more diff

test_names.py:8: AssertionError
```

The line with `>` is where it stopped. The lines with `E` explain. The left side is what your code returned, and the right side is what you expected, if you always write `assert actual == expected`. Keep this order in all tests, so that nobody has to think about it. For the dictionary you get this:

```text
E         Omitting 1 identical items, use -vv to show
E         Differing items:
E         {'ink': 6} != {'ink': 5}
E         Right contains 1 more item:
E         {'tax': 1}
```

pytest compares lists by position, dictionaries by key, sets by extra items and long texts line by line. With `-vv` nothing is shortened.

How does it do this with a normal `assert`? When pytest imports a test file, it rewrites the assert statements so that they remember the values of each part. This is called **assertion rewriting**. It happens in test files, in `conftest.py` and in plugins, not in your application.

### Numbers with a fraction

`0.1 + 0.2` is not exactly `0.3` in a computer. Use `pytest.approx` for a comparison with a small tolerance:

```python
# test_floats.py
import pytest


def test_average():
    assert (0.1 + 0.2) / 3 == pytest.approx(0.1)


def test_list_and_own_tolerance():
    assert [0.333, 0.667] == pytest.approx([1 / 3, 2 / 3], abs=0.001)
```

Without options the tolerance is one millionth of the expected value. That is relative, so with an expected value of exactly 0 it would be useless, and for this case a tiny absolute tolerance is used as well. Set `abs` yourself when you compare with 0. Do not use `approx` for money. Use whole cents or `Decimal`.

### Errors

To check that code raises an error, use `pytest.raises`:

```python
# test_age.py
import pytest


def parse_age(text):
    age = int(text)
    if age < 0:
        raise ValueError(f"age must not be negative: {age}")
    return age


def test_negative_age():
    with pytest.raises(ValueError, match="negative") as caught:
        parse_age("-1")
    assert "-1" in str(caught.value)
```

The test passes only if the block raises this error or a subclass of it. If nothing is raised, you see `DID NOT RAISE ValueError`. Two details matter:

- `match` is a **regular expression** that is searched in the message. Characters such as `(`, `.` or `?` have a special meaning in it. Use `re.escape(text)` for an exact text.
- Put only the one call that should fail into the block. A line **after** it in the block is never reached, and a line **before** it could raise the same error, and then the test passes for the wrong reason. For the same reason do not write `pytest.raises(Exception)`, because a typing error in the test would satisfy it.

Warnings work in the same way: `with pytest.warns(DeprecationWarning):`.

### A message of your own

`assert ok, "the import should accept old files"` prints your text on failure. Use it when the values alone do not explain the case. With a message, pytest still shows the values below it.

> Do not put the check in parentheses with a comma: `assert (x == 1, "text")` checks a tuple, and a tuple with two items is always true. The test can never fail. Python warns about it, so read the warnings.

### Exercise

This test passes although `parse_age` is wrong and accepts negative numbers. Find the reason and repair it.

```python
def test_negative_age():
    with pytest.raises(ValueError):
        age = parse_age("-1")
        print(int(f"{age} years"))
```

### Solution

`parse_age("-1")` returns -1 and raises nothing. Then `int("-1 years")` raises a `ValueError`, because this text is no number. So the expected error comes from the wrong line. Keep one call in the block, and check a word of the message:

```python
def test_negative_age():
    with pytest.raises(ValueError, match="negative"):
        parse_age("-1")
```

### Key points

- Write `assert actual == expected`, and pytest shows both values and the first difference.
- Use `-vv` to see complete values.
- Use `pytest.approx` for floating point numbers, not for money.
- `pytest.raises` fails when no error comes, and it should hold only the one call that must fail.

### Questions

Question: How can pytest show the values in a plain assert statement?
Answer: When it imports a test module, it rewrites the assert statements so that they keep the values of the parts of the expression. If the check fails, it builds a detailed message from them. Normal application modules are not rewritten.

Question: How do you test that a function raises an error with a certain message?
Answer: With pytest.raises(ValueError, match="...") as a context manager around the single call. match is a regular expression that is searched in the message, so I escape special characters. I check only the important part of the text.

Question: What is wrong with `assert (result == 5, "wrong result")`?
Answer: The parentheses create a tuple with two items, and a non-empty tuple is always true, so the test can never fail. The right form is assert result == 5, "wrong result" without parentheses.

Question: Why should you not use pytest.raises(Exception)?
Answer: Almost every mistake is a subclass of Exception, so a typing error or a missing import inside the block would make the test pass. I name the exact error type and often check part of the message.

## Choosing which tests to run
A big suite takes minutes. While you work on one function, you want the three tests that matter, now. And when a run ends with forty failures, you want to see one of them clearly. pytest has options for both, and a handful of them is enough for daily work.

### Selecting tests

```bash
pytest tests/test_prices.py
pytest tests/test_prices.py::test_ten_percent
pytest tests/test_cart.py::TestTotal::test_empty
pytest -k "discount and not negative"
pytest -m "not slow"
```

The form with `::` is the **node ID** of a test. pytest prints it in every report, so you can copy it from there. `-k` selects by parts of names. It looks at the names of the test, its class, its file and its markers, ignores upper and lower case, and understands `and`, `or` and `not`. `-m` selects by **marker**, a label that a later lesson explains.

### After a failure

| Option | Effect |
|---|---|
| `-x` | stop after the first failure |
| `--maxfail=3` | stop after three |
| `--lf` | run only the tests that failed last time |
| `--ff` | run all, those that failed first |
| `--sw` | stop at a failure and continue from there in the next run |
| `--nf` | tests in new files first |

A good rhythm for repairs is `pytest --lf -x`: work on one failed test until it is green, then run the command again and get the next one. At the end run everything, because your repair may have broken something else. pytest remembers the failures in the folder `.pytest_cache`. Put this folder into `.gitignore`.

### How much to print

| Option | Effect |
|---|---|
| `-v`, `-vv` | one line for each test, and complete differences |
| `-q` | short output |
| `-s` | do not capture `print`, show it at once |
| `-l` | show the local variables of a failed test |
| `-ra` | reasons for everything that did not simply pass |
| `--tb=short` | shorter traceback |
| `--tb=line` | one line for each failure |
| `--durations=10` | the ten slowest steps |

Without `-s`, pytest **captures** everything that is printed and shows it only for failed tests, under the heading "Captured stdout call". So a `print` that you put into a test is not lost. Run it, let the test fail, and you see the text next to the failure.

The letters in the progress line mean: `.` passed, `F` failed, `E` error in a fixture, `s` skipped, `x` expected failure, `X` unexpected pass.

### The debugger

`pytest --pdb` opens Python's debugger at the moment of a failure. You are in the function, with all variables, and can look at them. `--trace` stops at the beginning of each test. You can also write `breakpoint()` into the code. pytest then turns its capturing off for you while you work.

```text
(Pdb) p users
[{'name': 'Ana'}, {'name': 'Bo'}]
(Pdb) up
(Pdb) q
```

### Exit codes

A build server does not read text. It reads the **exit code** of the command.

| Code | Meaning |
|---|---|
| 0 | all tests passed |
| 1 | some tests failed |
| 2 | the run was interrupted, for example by Ctrl+C or an error while collecting |
| 3 | internal error in pytest |
| 4 | wrong use of the command |
| 5 | no tests were found |

Code 5 is a useful guard. If somebody moves the tests to another folder, the build does not stay green with zero tests. In a shell script, take care that a pipe does not swallow the code. With `pytest | tee log.txt`, the shell reports the code of `tee`. In bash, write `set -o pipefail` before it.

### Exercise

Twelve tests failed after a big change. Write the commands for these steps: (1) a list with one line for each failure, (2) only the first failure with its local variables, (3) only the failed tests again after your repair, (4) the final check.

### Solution

1. `pytest --tb=line -q`
2. `pytest --lf -x -l`. `--lf` limits the run to the twelve, `-x` stops at the first one and `-l` prints the variables.
3. `pytest --lf`
4. `pytest`, without options, since a repair can break tests that were green before.

If many tests fail with the same message, one shared cause such as a broken fixture is likely. The list from step 1 shows this at a glance.

### Key points

- Copy the node ID with `::` from the report to run one test.
- `-k` selects by name and `-m` by marker.
- `pytest --lf -x` is the fastest way through a list of failures.
- Output is captured and shown only for failed tests, unless you use `-s`.
- The exit code tells the build server the result, and code 5 means that no tests were found.

### Questions

Question: How do you run only one test, and how do you run all tests whose names contain a certain word?
Answer: One test by its node ID, for example pytest tests/test_cart.py::test_total. All with a word by pytest -k word, where I can also use and, or and not. For groups that names do not describe, I use markers and -m.

Question: You added a print to a test but see nothing. Why?
Answer: pytest captures the output and shows it only when the test fails. With -s it is printed at once. For a passing test I can also use -rP, which lists the captured output of passed tests.

Question: The build pipeline is green, but pytest reported failures in its log. How can this happen?
Answer: The exit code was lost. Typical reasons are a pipe such as pytest | tee log.txt, a script that runs another command afterward, or an || true at the end. The step must end with the exit code of pytest, for example with set -o pipefail.

Question: What is the difference between F and E in the output?
Answer: F means that the test itself failed, usually by an assert or an exception in it. E means that an error happened around the test, in a fixture during setup or cleanup. An E points to the environment or the fixture rather than to the tested code.

## One test with many inputs
A function that reads an age should be tried with `0`, `42`, an empty text, a negative number and a word. Copying the test five times is ugly. A loop inside one test is worse, because it stops at the first failure and does not say what happens with the others. pytest has a better way.

### Parametrize

```python
# test_age.py
import pytest


def parse_age(text):
    age = int(text)
    if age < 0:
        raise ValueError("age must not be negative")
    return age


@pytest.mark.parametrize("text, expected", [("0", 0), ("42", 42), (" 7 ", 8)])
def test_valid_age(text, expected):
    assert parse_age(text) == expected


@pytest.mark.parametrize("text", ["-1", "", "ten"])
def test_bad_age(text):
    with pytest.raises(ValueError):
        parse_age(text)
```

The first argument names the parameters, separated by commas. The second is a list with one tuple for each case. pytest calls the function once for each tuple and reports each call as its own test. With `-v`:

```text
test_age.py::test_valid_age[0-0] PASSED                                  [ 16%]
test_age.py::test_valid_age[42-42] PASSED                                [ 33%]
test_age.py::test_valid_age[ 7 -8] FAILED                                [ 50%]
test_age.py::test_bad_age[-1] PASSED                                     [ 66%]
test_age.py::test_bad_age[] PASSED                                       [ 83%]
test_age.py::test_bad_age[ten] PASSED                                    [100%]
```

One case failed, and the others still ran. The part in brackets is the **ID** of the case. You can run a single case with `pytest "test_age.py::test_valid_age[42-42]"`. The quotes stop the shell from reading the brackets itself.

(The third case is wrong on purpose: `int(" 7 ")` accepts the spaces and gives 7, not 8.)

### Good IDs

`test_bad_age[]` does not say much. Give names to cases that do not explain themselves:

```python
# test_shipping.py
import pytest


def shipping(total):
    return 0 if total >= 50 else 5


@pytest.mark.parametrize(
    "total, expected",
    [
        pytest.param(0, 5, id="empty order"),
        pytest.param(49, 5, id="just below the limit"),
        pytest.param(50, 0, id="exactly the limit"),
    ],
)
def test_shipping(total, expected):
    assert shipping(total) == expected
```

A failure now reads `test_shipping[exactly the limit]`, and you know what is broken before you open the file. For objects, pytest creates IDs such as `user0` and `user1`, which tell you nothing, so names are most useful there. `pytest.param` can also carry a marker, for example `marks=pytest.mark.xfail`, for one case only.

### Combinations

Two decorators on top of each other create every combination:

```python
# test_grid.py
import pytest


@pytest.mark.parametrize("size", ["s", "m"])
@pytest.mark.parametrize("color", ["red", "blue", "green"])
def test_label(color, size):
    assert f"{color}-{size}".count("-") == 1
```

This gives six tests. Be careful: three lists of ten values make a thousand tests. Use it only when combinations can really behave differently.

### When to split

It is tempting to put everything into one table:

```python
@pytest.mark.parametrize(
    "text, expected, error",
    [("5", 5, None), ("x", None, ValueError)],
)
def test_age(text, expected, error):
    if error:
        with pytest.raises(error):
            parse_age(text)
    else:
        assert parse_age(text) == expected
```

A test with an `if` has two jobs. Write two tests, one for the good values and one for the errors. As a rule, all rows of a table should go through the same lines of the test.

### Subtests

Since pytest 9 there is also a built-in fixture `subtests`. It is for checks whose list you know only while the test runs, for example one check for each file that a program created:

```python
# test_files.py
def test_every_line_is_a_number(subtests):
    for number, line in enumerate(["10", "20", "3O"], start=1):
        with subtests.test(msg="line", number=number):
            assert line.isdigit()
```

Each failed block is reported on its own, and the loop continues. If you know the cases in advance, prefer `parametrize`, because you can then select and repeat a single case.

### Exercise

Write a parametrized test for `is_leap(year)` with the years 2024 (yes), 2023 (no), 2100 (no) and 2000 (yes). Give each case a name that explains why it is there.

### Solution

```python
# test_leap.py
import pytest


def is_leap(year):
    return year % 4 == 0 and (year % 100 != 0 or year % 400 == 0)


@pytest.mark.parametrize(
    "year, expected",
    [
        pytest.param(2024, True, id="divisible by 4"),
        pytest.param(2023, False, id="not divisible by 4"),
        pytest.param(2100, False, id="century"),
        pytest.param(2000, True, id="fourth century"),
    ],
)
def test_is_leap(year, expected):
    assert is_leap(year) is expected
```

Each row stands for one branch of the rule. A fifth year such as 2028 would only repeat the first row.

### Key points

- `parametrize` turns one function into several tests, and each case passes or fails alone.
- Use `pytest.param(..., id="...")` when the values do not explain the case.
- Stacked decorators create all combinations, so the number of tests grows quickly.
- If a test needs an `if` for its cases, split it.

### Questions

Question: Why is parametrize better than a loop over the cases inside one test?
Answer: Each case is a separate test with its own name and result. In a loop the first failure stops the test, and the remaining cases are not checked. I can also select a single case or mark one case, for example as an expected failure.

Question: How do you run a single case of a parametrized test?
Answer: With its node ID including the part in brackets, in quotes, for example pytest "tests/test_age.py::test_valid_age[42-42]". pytest -k with a part of the ID works too. Clear IDs make this easier.

Question: What happens when you put two parametrize decorators on one test?
Answer: pytest runs the test for every combination of both lists. Three values and four values give twelve tests. This is useful for independent settings, but the number grows quickly.

Question: One of ten cases is known to be broken because of an open bug. How do you handle it?
Answer: I wrap this case in pytest.param with marks=pytest.mark.xfail and a reason that names the bug. The other nine still protect the code. In strict mode the case fails as soon as the bug is fixed, which reminds me to remove the mark.
