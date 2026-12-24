---
title: In depth
level: advanced
---

## What coverage does and does not tell you
Coverage measures which lines or branches ran during the tests. Low coverage reliably shows code that no test touches. High coverage does not show that the tests are good, because a line can run without anyone checking its result. Branch coverage is more useful than line coverage, since it notices an `if` whose false side was never taken. If you turn a number into a strict target, people write tests that run code and assert nothing.

Mutation testing asks a better question. It makes small changes to the code, such as `>=` into `>`, and runs the tests. If they all still pass, that change survived and you have found a gap. It is slow, so teams often use it only on important modules or on changed code.

```python
def can_vote(age):
    return age >= 18


def can_vote_mutant(age):
    return age > 18


def suite(f):
    return f(30) is True and f(5) is False


print("original passes:", suite(can_vote))
print("mutant passes:", suite(can_vote_mutant))
```

Output:
```text
original passes: True
mutant passes: True
```

### Key points

- The tests never check the limit itself.

### Questions

Question: In that example the tests cover every line, but the changed version also passes. What does this tell you?
Answer: The tests never check the limit itself. Full coverage only means the line ran, so the suite needs a case for exactly 18, which would fail on the changed version.

## Making code easy to test
Code is hard to test when it reaches out for what it needs: the current time, a random number, a global setting, a network client made inside the function. Pass these in instead. This is dependency injection, and it can be as simple as one more parameter. Then a test can supply a fixed clock and get the same result every day. Another strong pattern is to split the work: put the decisions in pure functions that take data and return data, and keep a thin outer layer that does the input and output. The core needs no mocks at all, and the outer layer has little logic left to get wrong. Do not add an interface for everything just for tests. Do it where a real border exists.

```python
from datetime import date


def is_overdue(due, today):
    return today > due


print(is_overdue(date(2031, 5, 1), today=date(2031, 5, 1)))
print(is_overdue(date(2031, 5, 1), today=date(2031, 5, 2)))
```

Output:
```text
False
True
```

### Key points

- Pass the current date in as a parameter, or pass in a clock object.

### Questions

Question: A function calls the system clock directly and its test fails on some days. How do you change the design?
Answer: Pass the current date in as a parameter, or pass in a clock object. The test can then give a fixed date and check the exact limits, while production code supplies the real one.

## Choosing the level for a test
Unit tests are fast and point at the exact failure, but they cannot show that parts fit together. Integration tests check the joints, such as your queries against a real database. End to end tests use the whole system as a user does. They give the most confidence per test, but they are slow and fail for many reasons that are not bugs. A common balance is many unit tests, fewer integration tests and a small number of end to end tests for the most important journeys. The right mix depends on the code. A service that mostly moves data between a database and a queue has little logic of its own, so integration tests give it more value. Test each risk at the lowest level that can really catch it, and do not repeat the same check at every level.

### Key points

- The main risk is in the queries and the schema, and a mocked database never runs them.

### Questions

Question: A service mostly runs database queries and has little logic. Why might unit tests with a mocked database be the wrong focus?
Answer: The main risk is in the queries and the schema, and a mocked database never runs them. Integration tests against a real database would catch wrong queries, while the mocked tests would only confirm that calls were made.
