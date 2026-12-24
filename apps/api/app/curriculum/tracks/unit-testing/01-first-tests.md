---
title: First tests
level: basic
---

## What a test is and why teams write them
You change one line in a program and it still starts. Does everything else still work? You could open the application and click through it, but tomorrow you change another line, and nobody clicks through fifty screens twice a day. So mistakes slip in and users find them. An **automated test** solves this: it is a small program that runs your program and checks the result by itself.

### The smallest useful test

A test needs three things: some input, a call, and a check that can fail.

```python
def price_with_tax(price, rate):
    return round(price * (1 + rate), 2)


def test_adds_tax():
    assert price_with_tax(50, 0.2) == 60.0


test_adds_tax()
print("passed")
```

Output:
```text
passed
```

`assert` checks a condition. If the condition is true, nothing happens. If it is false, Python raises an `AssertionError` and the test fails. The important part is that the test decides **by itself** whether the result is right. A script that only prints `60.0` for a human to look at is not a test, because somebody must know that 60.0 is correct, and must look every time.

A **unit test** checks one small piece of code, such as a function or a class, without a network, a database or a real clock. That makes it fast. Thousands can run in seconds, so you can run them after every change.

### What you gain

- **Early feedback.** You learn about a mistake minutes after you made it, while you still remember the change. A mistake found by a customer costs a report, a search, a new release and some trust.
- **Safety to change code.** A **regression** is something that used to work and is now broken. Tests that ran before your change and run after it show regressions at once. This is what makes it safe to clean up old code.
- **Documentation that cannot be out of date.** A test shows how the code is meant to be called and what it should return. If that stops being true, the test fails.
- **Better design.** Code that is hard to test is often hard to use as well. The test is the first user of your function.

### A test must be able to fail

Look at this test. It passes, and it is worthless.

```python
def is_adult(age):
    return age > 18


def test_is_adult():
    result = is_adult(18)
    assert result is not None


test_is_adult()
print("passed, but 18 is wrong:", is_adult(18))
```

Output:
```text
passed, but 18 is wrong: False
```

The rule says that a person of 18 is an adult, so the function has a bug. The test calls the function, but its check would accept any answer. For this reason, always see a new test fail once. Write it before the code exists, or break the code on purpose for a moment, run the test, and look at the message. A test that you have never seen fail may be checking nothing.

### What tests cannot do

Tests show that some examples work. They cannot show that no mistake is left, because you never try every input. They also check what the author expected. If you misunderstood the requirement, the code and the test contain the same misunderstanding, and both agree. So tests do not replace talking to users, reviewing code or trying the product by hand. They take over the part that people are bad at: checking the same thing again and again without getting tired.

Tests also cost something. You write them, you wait for them, and you change them when the behavior changes. A good suite is therefore not the largest one. It is one in which each test would tell you something useful by failing.

### Exercise

The function `initials(name)` should turn `"Mira Olsen"` into `"MO"`. Write a test with two checks: the example above, and a name in small letters, `"mira olsen"`, which should also give `"MO"`. Then write the function. Break it once and see the test fail.

### Solution

```python
def initials(name):
    return "".join(part[0].upper() for part in name.split())


def test_initials():
    assert initials("Mira Olsen") == "MO"
    assert initials("mira olsen") == "MO"


test_initials()
print("passed")
```

Output:
```text
passed
```

If you remove `.upper()`, the second check fails while the first one still passes. That shows that the second example adds something.

### Key points

- A test runs code and decides by itself whether the result is right.
- Unit tests are small and fast, so you can run them after every change.
- Tests catch regressions, and this makes it safe to change code.
- See every new test fail once, because a test that cannot fail proves nothing.
- Passing tests show that some examples work, not that the program has no bugs.

### Questions

Question: What is a unit test?
Answer: It is an automated check of one small piece of code, such as a function or class, in isolation from slow or unreliable things like the network and the database. It supplies input, calls the code and decides by itself whether the result is right. Because it is fast and exact, it can run after every change.

Question: Why should you make sure that a new test can fail?
Answer: A test may pass for the wrong reason, for example because it never calls the code or its check accepts anything. Seeing it fail when the code is missing or broken proves that it can catch the mistake it was written for.

Question: All tests pass. Does this mean that the software is correct?
Answer: No. It means that the examples in the tests behave as the authors expected. Inputs that nobody thought of are not covered, and a misunderstood requirement appears in both the code and the test. Tests lower the risk but cannot prove that there are no bugs.

Question: A manager says that tests slow the team down. What do you answer?
Answer: Writing a test takes time today, but without tests every change needs slow manual checking or carries the risk of a regression in production. The benefit grows with every later change to the same code. I would also agree that useless tests are a real cost, so we should write those that would tell us something by failing.

## Arrange, act and assert
A test is read far more often than it is written. Usually somebody reads it because it has just failed, on a busy day, in code that they do not know. If they can see in a few seconds what was checked and why, the test has done its job. A fixed shape helps with this.

### Three steps

Most good tests have three steps, in this order:

1. **Arrange**: prepare the objects and data.
2. **Act**: call the one thing that you want to test.
3. **Assert**: check the result.

```python
class Cart:
    def __init__(self):
        self.lines = []

    def add(self, name, price, quantity=1):
        self.lines.append((name, price, quantity))

    def total(self):
        return sum(price * quantity for _, price, quantity in self.lines)


def test_total_multiplies_price_by_quantity():
    cart = Cart()
    cart.add("pen", price=2, quantity=3)

    total = cart.total()

    assert total == 6


test_total_multiplies_price_by_quantity()
print("passed")
```

Output:
```text
passed
```

The empty lines separate the steps. In a larger test they help more than comments such as `# arrange`. Some people know the same shape as **given, when, then**: given a cart with three pens, when I ask for the total, then it is 6.

If a test acts, asserts, acts again and asserts again, it is usually two tests in one. The first failure stops it, and you do not learn whether the second part works. Split it. Several asserts are fine when they describe one result, for example the status and the body of one answer.

### Names that report the problem

When a test fails, you see its name first. Compare these:

| Weak name | Strong name |
|---|---|
| `test_cart` | `test_total_of_empty_cart_is_zero` |
| `test_login_2` | `test_login_rejects_expired_password` |
| `test_works` | `test_order_ships_free_from_fifty` |

A strong name says what the situation is and what should happen. If you need the word "and" in the name, the test probably checks two things. Long names are fine, because nobody ever has to call this function by hand.

### Show what matters, hide what does not

A reader should see the cause of the expected result inside the test. Values that matter belong in the test. Values that do not matter should not look important.

```python
def discount(customer, total):
    return total // 10 if customer["orders"] >= 5 else 0


def customer_with(**changes):
    base = {"name": "Any Name", "city": "Any City", "orders": 0}
    return {**base, **changes}


def test_fifth_order_earns_ten_percent():
    regular = customer_with(orders=5)

    assert discount(regular, total=80) == 8


test_fifth_order_earns_ten_percent()
print("passed")
```

Output:
```text
passed
```

The helper `customer_with` fills in a name and a city, because the function might need them, but the test mentions only `orders=5`. That is the reason for the discount. Compare it with a test that creates a customer with eight fields: the reader must guess which of them leads to the discount.

### No logic in tests

Avoid loops with conditions and calculations in a test. If the test computes the expected value with the same formula as the code, it repeats the mistake of the code:

```python
def net(gross):
    return gross / 1.2


def test_repeats_the_formula():
    assert net(120) == 120 / 1.2


def test_states_the_answer():
    assert net(120) == 100


test_repeats_the_formula()
test_states_the_answer()
print("both pass, but only one says what is right")
```

Output:
```text
both pass, but only one says what is right
```

Work out the expected value on paper and write it down as a plain number. A little repetition between tests is acceptable. In production code you avoid repetition so that a change is needed in one place. In tests it is more important that each one can be read alone, from top to bottom.

### Exercise

This test has three problems. Name them and write better tests.

```python
def test_cart():
    cart = Cart()
    assert cart.total() == 0
    cart.add("pen", 2, 3)
    cart.add("ink", 5)
    assert cart.total() == sum(p * q for _, p, q in cart.lines)
```

### Solution

The name says nothing, two behaviors are checked in one test, and the second check repeats the formula of the code and reads its inner list.

```python
def test_empty_cart_costs_nothing():
    assert Cart().total() == 0


def test_total_adds_all_lines():
    cart = Cart()
    cart.add("pen", price=2, quantity=3)
    cart.add("ink", price=5)

    assert cart.total() == 11
```

Now each failure names its own problem, and the expected 11 was worked out by hand: 6 for the pens and 5 for the ink.

### Key points

- Arrange, act and assert, with one act in each test.
- The name states the situation and the expected result.
- Show the values that cause the result and hide the rest behind a helper.
- Write the expected value as a plain number, not as a copy of the formula.

### Questions

Question: What does the arrange, act, assert pattern give you?
Answer: Every test has the same shape: prepare, call one thing, check the result. A reader finds at once what is tested and what is expected. It also shows when a test does too much, because there is then more than one act.

Question: Should a test have only one assert?
Answer: It should check one behavior, and this may need several asserts, for example on the status and the content of one result. If the asserts belong to different behaviors, I split the test, because the first failure would hide the others and the name could not describe both.

Question: Why is it a problem to calculate the expected value in the test with the same formula as the code?
Answer: If the formula is wrong, the test is wrong in the same way and passes. The test should state the answer that I know from the requirement, as a plain value worked out separately.

Question: Repetition is bad in production code. Why do people accept some of it in tests?
Answer: A test must be easy to read alone, often by somebody who sees it for the first time after a failure. If its setup is spread over helpers and base classes, the reader has to collect it first. So I share boring details through helpers but keep the values that matter in the test.

## Running tests with a framework
So far you called each test function by hand. With three hundred tests this does not work. You forget to call one, the first failure stops everything, and the report is one line. A **test framework** finds your tests, runs each one separately, and reports all results. Every language has at least one, and they all work in a similar way.

### A first test class

Python ships with `unittest`. Tests are methods whose names start with `test`, in a class that extends `TestCase`.

```python
# test_basket.py
import unittest


def shipping(total):
    return 0 if total >= 50 else 5


class ShippingTest(unittest.TestCase):
    def test_small_order_pays_shipping(self):
        self.assertEqual(shipping(20), 5)

    def test_order_of_fifty_is_free(self):
        self.assertEqual(shipping(50), 0)

    def test_wrong_on_purpose(self):
        self.assertEqual(shipping(49), 0)


if __name__ == "__main__":
    unittest.main()
```

Run it from the folder of the file:

```bash
python -m unittest test_basket.py
```

The report looks like this:

```text
..F
======================================================================
FAIL: test_wrong_on_purpose (test_basket.ShippingTest.test_wrong_on_purpose)
----------------------------------------------------------------------
Traceback (most recent call last):
  File "/work/test_basket.py", line 17, in test_wrong_on_purpose
    self.assertEqual(shipping(49), 0)
AssertionError: 5 != 0

----------------------------------------------------------------------
Ran 3 tests in 0.001s

FAILED (failures=1)
```

Read it from the top. Each dot is a passed test and `F` is a failure. Then comes a section for each failure, with the name of the test, the line and both values. At the end there is a summary. The other tests still ran, although one failed.

A **failure** means that a check was false. An **error**, shown as `E`, means that the test stopped with an unexpected exception. Both need your attention, but an error often says that the setup is broken.

### Setup and cleanup

Tests in a class often need the same object. `setUp` runs before **each** test and `tearDown` runs after each one, also when the test fails.

```python
import unittest

log = []


class OrderTest(unittest.TestCase):
    def setUp(self):
        log.append("setup")
        self.items = ["pen"]

    def tearDown(self):
        log.append("cleanup")

    def test_adds(self):
        self.items.append("ink")
        self.assertEqual(len(self.items), 2)

    def test_starts_with_one(self):
        self.assertEqual(len(self.items), 1)


unittest.main(exit=False)
print(log)
```

Output:
```text
['setup', 'cleanup', 'setup', 'cleanup']
```

The framework makes a new object of the class for every test, so `self.items` is fresh each time and one test cannot disturb the next. (The normal report goes to the error stream. Only the last line is printed by our program.)

### The exit code

When all tests pass, the command ends with exit code 0. When one fails, it ends with another number. People rarely look at it, but build servers depend on it. This single number decides whether a change may be merged. If you wrap the test command in a script of your own, make sure that the script passes the code on.

### The same ideas in other languages

| Idea | unittest | pytest | JUnit | Jest |
|---|---|---|---|---|
| A test | method `test_...` | function `test_...` | method with `@Test` | `test("...", fn)` |
| Before each | `setUp` | fixture | `@BeforeEach` | `beforeEach` |
| Before all | `setUpClass` | fixture with a wider scope | `@BeforeAll` | `beforeAll` |
| Equal | `assertEqual(a, b)` | `assert a == b` | `assertEquals(expected, actual)` | `expect(a).toBe(b)` |
| Skip | `@unittest.skip` | `@pytest.mark.skip` | `@Disabled` | `test.skip` |

Most modern languages follow the same structure, so once you know one framework, you learn another in an afternoon. The hard part of testing is not the framework. It is the choice of what to check.

> A framework finds tests by name or by annotation. A method called `check_total` in a `unittest` class is never run, and nobody tells you. If the number of tests in the report is lower than you expect, look at the names.

### Exercise

A colleague moved the creation of the list from `setUp` to the class body, `items = ["pen"]`, "because it is shorter". `test_starts_with_one` now fails in the full run and passes alone. Why?

### Solution

A list in the class body is created once and shared by all objects of the class. `test_adds` runs first, because `unittest` sorts by name, and appends to this shared list. Then `test_starts_with_one` sees two items. When it runs alone, nobody has changed the list. With `setUp`, every test gets its own new list.

### Key points

- A framework finds the tests, runs each one separately and reports every failure.
- A failure is a false check, and an error is an unexpected exception.
- `setUp` runs before each test, so every test gets fresh objects.
- Build servers look only at the exit code of the test command.
- A test with a wrong name is not found and gives no warning.

### Questions

Question: What does a test framework do for you?
Answer: It finds tests by a naming rule or annotation, runs each one separately, prepares and cleans up around it, and collects all results into one report. One failing test does not stop the others. It also ends with an exit code that a build server can use.

Question: What is the difference between a failure and an error in a test report?
Answer: A failure means that the code ran and a check was false. An error means that an unexpected exception stopped the test, for example in the setup. An error often points to a broken environment or test, and a failure to a wrong result.

Question: Why is setup usually done before each test and not once for all tests?
Answer: Fresh objects keep the tests independent. If they share an object, one test can change it and make another fail, depending on the order. I share setup only when it is slow and nobody changes it, or when each test undoes its changes.

Question: The build is green, but you know that one of the tests fails on your computer. What could be wrong with the build script?
Answer: The script may lose the exit code, for example because it runs another command after the tests or sends their output through a pipe. Then the build sees success. The test may also not be found on the server, so I would compare the number of tests as well.

## Checks that explain a failure
Two tests can catch the same bug and still differ a lot in value. One says `False is not true`. The other says `expected ['ink', 'pen'] but got ['pen']`. With the second you may know the cause without opening the code. A good check compares the right thing, in the right way, and says what it saw.

### Compare whole values

Compare the value itself instead of a yes or no question about it.

```python
import unittest


class ShowMessages(unittest.TestCase):
    def runTest(self):
        items = ["pen"]
        for check in (
            lambda: self.assertTrue(items == ["ink", "pen"]),
            lambda: self.assertEqual(len(items), 2),
            lambda: self.assertIn("ink", items),
        ):
            try:
                check()
            except AssertionError as error:
                print(error)


ShowMessages().runTest()
```

Output:
```text
False is not true
1 != 2
'ink' not found in ['pen']
```

The first message tells you nothing. The second tells you that something is missing, but not what. The third names the problem. The rule is simple: give the framework both values, and it can show you both.

### Which argument is expected?

`assertEquals(expected, actual)` in JUnit takes the expected value first. If you swap them, the test still works, but the message says "expected 5 but was 0" when it is the other way around, and somebody loses an hour. Learn the order of your framework. With `expect(actual).toBe(expected)` in Jest, the order is part of the sentence.

### Numbers with a fraction

A computer stores most decimal fractions only approximately. So an exact comparison of floating point results fails for no good reason:

```python
import math

total = 0.1 + 0.2
print(total == 0.3, total)
print(math.isclose(total, 0.3, abs_tol=1e-9))
```

Output:
```text
False 0.30000000000000004
True
```

Every framework has a check with a tolerance: `assertAlmostEqual` in unittest, `pytest.approx` in pytest, `assertEquals(expected, actual, delta)` in JUnit, `toBeCloseTo` in Jest. For money, do not use a tolerance. Store whole cents or a decimal type and compare exactly.

### Collections without an order

If the code promises the right items but no order, do not check the order. `assertEqual(result, ["a", "b"])` on such a result fails some day when the order changes. Use `assertCountEqual` in unittest, or sort both sides, or compare sets if duplicates do not matter. On the other hand, if the order is part of the promise, as in a list of the best sellers, check it.

### Errors are behavior too

Code should fail in a clear way on bad input, and this deserves a test. Here is a common mistake:

```python
import unittest


def withdraw(balance, amount):
    return balance - amount


class WithdrawTest(unittest.TestCase):
    def test_wrong_way(self):
        try:
            withdraw(10, 11)
        except ValueError as error:
            self.assertIn("enough", str(error))

    def test_right_way(self):
        with self.assertRaises(ValueError) as caught:
            withdraw(10, 11)
        self.assertIn("enough", str(caught.exception))


result = unittest.main(exit=False).result
print([test.id().split(".")[-1] for test, _ in result.failures])
```

Output:
```text
['test_right_way']
```

`withdraw` forgets to check the balance and raises nothing. In the first test, the `except` part never runs, so no check runs, and the test passes. `assertRaises` fails when no error comes, and this is what you want.

Check the type of the error and perhaps one important word of the message. If you compare the whole text, the test breaks with every improvement of the wording. Keep only the one call that should fail inside the `with` block. Otherwise an earlier line may raise the same error and the test passes for the wrong reason.

### A message of your own

When a value alone does not explain the case, add a message, as in `assertEqual(tax, 19, "rate for books")`. This helps in loops and with numbers that look alike. Do not repeat what the framework already prints.

### Exercise

Improve these three checks: `assert (total > 59.99 and total < 60.01) == True`, `assertTrue(user is None)`, and `assertEqual(str(error), "Amount 11 is larger than the balance 10 of account 7")`.

### Solution

- Use the tolerance check of the framework, `assertAlmostEqual(total, 60, places=2)`. It prints both values. If this is money, compare whole cents with `assertEqual`.
- Use `assertIsNone(user)`. On failure it shows which user was there.
- Check the type with `assertRaises` and one part that matters, `assertIn("balance", str(error))`. The rest of the sentence may then change.

### Key points

- Give the framework both values, so that the message shows them.
- Compare floating point numbers with a tolerance and money exactly.
- Check the order of a collection only if the order is promised.
- A test for an error must fail when no error comes.

### Questions

Question: What is wrong with a test that calls the code in a try block and makes its check only in the catch block?
Answer: If the code raises no error, the catch block never runs, no check happens and the test passes although the behavior is broken. Use the tool of the framework, such as assertRaises, which fails when the expected error does not come.

Question: Why is `assertTrue(a == b)` worse than `assertEqual(a, b)`?
Answer: Both catch the same mistake, but the first can only report that False is not true. The second knows both values and shows them, often with the difference marked. That can save you a debugging session.

Question: How do you test a calculation with floating point numbers?
Answer: With a tolerance, for example assertAlmostEqual or approx, because most decimal fractions are stored only approximately. I choose the tolerance from what the use needs. For money I avoid floating point completely and compare whole cents or decimals exactly.

Question: How exactly should a test check an error message?
Answer: It should check the type of the error and at most the part of the message that users or programs depend on, such as the name of the wrong field. Comparing the complete text makes the test fail on every change of wording without finding a bug.
