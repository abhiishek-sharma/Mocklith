---
title: Unit testing
group: tools
summary: Write small, fast tests that catch real mistakes and survive refactoring.
aliases: unit tests, TDD, test driven development, unittest
---

# Basic

## What a unit test checks
A unit test runs one small piece of code, such as a function, and checks the result. Most tests have three steps: arrange the input, act by calling the code, and assert that the result is right. Unit tests are fast because they use no network, no database and no real clock, so you can run them after every change. They tell you at once when a change breaks something that worked. Always see a new test fail once, for example by breaking the code on purpose. A test that cannot fail proves nothing.

```python
def price_with_tax(price, rate):
    return round(price * (1 + rate), 2)


def test_adds_tax():
    price, rate = 50, 0.2  # arrange
    result = price_with_tax(price, rate)  # act
    assert result == 60.0  # assert


test_adds_tax()
print("passed")
```

Output:
```text
passed
```

Question: Why should you make sure that a new test can fail?
Answer: A test may pass for the wrong reason, for example because it never calls the code or checks nothing useful. Seeing it fail when the code is broken shows that it can really catch the mistake.

## Choosing the cases to test
You cannot test every input, so choose the ones most likely to reveal a mistake. Take one normal case, then the edges: empty, zero, one, the largest allowed value, and the values just below and just above each limit. Off by one errors live there. Inputs that the code treats in the same way form a group, and one example from each group is usually enough. Ten tests of ordinary values feel thorough but often check the same path ten times. When a bug is found, add its input as a new test before you fix it.

```python
def shipping(total):
    return 0 if total >= 50 else 5


cases = [(0, 5), (49, 5), (50, 0), (51, 0)]
for total, expected in cases:
    assert shipping(total) == expected, total
print(len(cases), "cases passed")
```

Output:
```text
4 cases passed
```

Question: Shipping is free from 50 upward. Which totals would you test, and why those?
Answer: Test 49, 50 and 51, because mistakes such as using greater than instead of at least show up right at the limit. Add zero as an extreme and maybe one ordinary value.

## Testing that errors happen
Code should fail in a clear way on bad input, and that behavior deserves tests too. The test must pass only if the right error is raised. A common mistake is a `try` block around the call with the check in the `except` part. If no error is raised, the check is skipped and the test passes. Test frameworks have a tool for this, such as `assertRaises` in Python's `unittest` or `assert.throws` in Node. Check the type of error, and perhaps an important part of the message, but not the whole text, or the test breaks with every small change of wording.

```javascript
import assert from "node:assert/strict";

function withdraw(balance, amount) {
  if (amount > balance) throw new RangeError("Not enough money");
  return balance - amount;
}

assert.equal(withdraw(10, 4), 6);
assert.throws(() => withdraw(10, 11), RangeError);
console.log("passed");
```

Output:
```text
passed
```

Question: What is wrong with a test that calls the code in a try block and makes its check only in the catch block?
Answer: If the code raises no error, the catch block never runs and the test passes although the behavior is broken. The test must fail when the expected error does not happen.

# Intermediate

## Stubs, mocks and fakes
A test double stands in for something slow, costly or hard to control. A stub returns fixed answers. A mock records how it was called, so the test can check the call. A fake is a simple working version, such as a store that keeps its data in memory. Use a double at the border of your system: the network, the clock, the mail service. If you replace every internal class as well, the test only repeats the code line by line and proves little. Also remember that a stub returns what you believe the real service returns. If that belief is wrong, the tests pass and production fails, so keep a few tests against the real thing.

```python
class FakeMailer:
    def __init__(self):
        self.sent = []

    def send(self, to, subject):
        self.sent.append((to, subject))


def register(email, mailer):
    mailer.send(email, "Welcome")


mailer = FakeMailer()
register("sam@example.com", mailer)
assert mailer.sent == [("sam@example.com", "Welcome")]
print("one mail recorded")
```

Output:
```text
one mail recorded
```

Question: What is the risk of replacing every dependency with a mock?
Answer: The tests then check only that the code calls the mocks as written, and the mocks return what you assumed. They break when you refactor and can still pass when the real parts do not work together.

## Keeping tests independent
Each test should pass alone, in any order, and many times in a row. Trouble starts when tests share state: a global list, a file or a database row that one test changes and another reads. Then a failure depends on which tests ran before it, and it is slow to find. Create fresh data for each test, usually in a setup function, and clean up what you must share. Running the tests in random order brings hidden links to light. Avoid the opposite trap too: if setup builds a huge set of data for everyone, readers cannot see which part matters for the test in front of them.

```python
import unittest


class CartTest(unittest.TestCase):
    def setUp(self):
        self.cart = []

    def test_add(self):
        self.cart.append("pen")
        self.assertEqual(self.cart, ["pen"])

    def test_starts_empty(self):
        self.assertEqual(self.cart, [])


result = unittest.TestResult()
unittest.defaultTestLoader.loadTestsFromTestCase(CartTest).run(result)
print(result.testsRun, "run,", len(result.failures), "failed")
```

Output:
```text
2 run, 0 failed
```

Question: A test fails in the full run but passes when you run it alone. What do you suspect?
Answer: Another test probably leaves shared state behind, such as a changed global, file or database row. Give each test fresh data or proper cleanup, and use random order to find other cases.

## Test behavior, not the implementation
A good test describes what the code promises, not how it does it. It calls the public function and checks the result or the visible effect. If a test looks at private fields or counts internal calls, it fails when you clean up the code without changing what it does. Such tests make refactoring expensive, and people start to ignore them. Ask yourself: if I rewrote this function in another way, should this test still pass? If yes, the test must not know about the current way. Good names help as well: `rejects an expired coupon` says more than `test coupon 2`.

```javascript
import assert from "node:assert/strict";

class Basket {
  #lines = new Map();
  add(name, price) {
    this.#lines.set(name, price);
  }
  total() {
    return [...this.#lines.values()].reduce((sum, price) => sum + price, 0);
  }
}

const basket = new Basket();
basket.add("pen", 2);
basket.add("book", 9);
assert.equal(basket.total(), 11);
console.log("total is right");
```

Output:
```text
total is right
```

Question: Why does a test that checks private fields make refactoring harder?
Answer: It depends on how the code works inside. A change that keeps the same behavior still breaks the test, so you must rewrite tests that should have protected you during the change.

# Advanced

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

Question: A function calls the system clock directly and its test fails on some days. How do you change the design?
Answer: Pass the current date in as a parameter, or pass in a clock object. The test can then give a fixed date and check the exact limits, while production code supplies the real one.

## Choosing the level for a test
Unit tests are fast and point at the exact failure, but they cannot show that parts fit together. Integration tests check the joints, such as your queries against a real database. End to end tests use the whole system as a user does. They give the most confidence per test, but they are slow and fail for many reasons that are not bugs. A common balance is many unit tests, fewer integration tests and a small number of end to end tests for the most important journeys. The right mix depends on the code. A service that mostly moves data between a database and a queue has little logic of its own, so integration tests give it more value. Test each risk at the lowest level that can really catch it, and do not repeat the same check at every level.

Question: A service mostly runs database queries and has little logic. Why might unit tests with a mocked database be the wrong focus?
Answer: The main risk is in the queries and the schema, and a mocked database never runs them. Integration tests against a real database would catch wrong queries, while the mocked tests would only confirm that calls were made.
