---
title: The basics
level: basic
---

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

### Key points

- Check the names.

### Questions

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

### Key points

- Each case is reported as a separate test, so you see exactly which inputs fail.

### Questions

Question: Why is parametrize better than a loop over the cases inside one test?
Answer: Each case is reported as a separate test, so you see exactly which inputs fail. In a loop the first failure stops the test, and the cases after it are never checked.
