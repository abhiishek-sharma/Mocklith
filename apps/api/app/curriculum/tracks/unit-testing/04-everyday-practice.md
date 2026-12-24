---
title: Testing as part of daily work
level: intermediate
---

## What is worth testing
Nobody has time to test everything, and a suite that tries becomes slow and annoying. Some teams answer this with a rule such as "every method gets a test". That produces hundreds of tests that find nothing. A better question is: what could break here, how bad would it be, and would this test notice?

### Test behavior, not the implementation

A test should describe what the code **promises** to its users. It should not know how the promise is kept. Compare these two tests of the same class:

```python
class Basket:
    def __init__(self):
        self._lines = {}

    def add(self, name, price):
        self._lines[name] = price

    def total(self):
        return sum(self._lines.values())


def test_knows_the_inside():
    basket = Basket()
    basket.add("pen", 2)
    assert basket._lines == {"pen": 2}


def test_knows_the_promise():
    basket = Basket()
    basket.add("pen", 2)
    basket.add("book", 9)
    assert basket.total() == 11


test_knows_the_inside()
test_knows_the_promise()
print("both pass today")
```

Output:
```text
both pass today
```

Next month somebody replaces the dictionary with a list, because two pens should be possible. The total is still right for this case. The first test fails, the second does not. The first test punishes a good change. After a few such days, people change tests without thinking until they are green, and then the tests protect nothing.

Ask yourself: **if I wrote this code in a completely different way, should the test still pass?** If yes, the test must not mention the current way.

### Where tests pay most

- **Rules and calculations**: prices, taxes, permissions, dates, parsing. Many cases, clear answers, easy to get wrong.
- **Boundaries and error paths.** They are rarely tried by hand.
- **Every bug that was found.** First write a test that fails because of the bug, then fix it. This proves that you understood the cause and that the bug cannot come back unnoticed.
- **Code that changes often**, and code that many other parts use.
- **Things that would be expensive**: losing data, charging twice, showing data to the wrong user.

### Where tests pay little

- Getters, setters and constructors that only store a value.
- The framework or the library. Its authors have tested it. Test **your use** of it, for example your query.
- Constants and texts. A test that repeats the text of a button fails with each new wording.
- A wrapper that only passes a call along.
- A prototype that you will throw away next week.

A simple method can still be covered, because a test of something bigger uses it. It only does not need a test of its own.

### How to think about one function

Go through these questions for each function that matters:

1. What is the normal case? One test.
2. What are the classes and boundaries of each input? Usually two to six cases.
3. What must be refused, and how?
4. What effects does it have outside, and when must it have **none**?
5. Does something depend on what happened before, such as a second call?

Then stop. If the next test follows the same path with other numbers, it adds waiting time and no information.

### Risk decides the amount

Multiply two estimates in your head: how likely is a mistake here, and how much would it hurt? The calculation of an invoice is likely to be wrong and hurts a lot, so it deserves dozens of cases. An internal page that shows the version number is simple and harmless, and one glance is enough. The same team can be strict in one module and relaxed in another. That is a decision, not laziness.

### Exercise

You take over a small service with no tests. It has a function that calculates refunds, a class with twelve getters, a function that formats a date for the log, and the code that sends refunds to the bank. You have one day. What do you do?

### Solution

The refund calculation comes first: normal case, boundaries, partial refunds, and refusal when the refund is larger than the payment. Next comes the code that sends money. With a stand-in for the bank, test that a refund is sent once, that an error is reported, and above all that a retry does not send it twice. The date format gets one test at most. The getters get none, since the other tests use those that matter.

### Key points

- Test what the code promises, so that you can change how it works.
- Begin with rules, boundaries, error paths and past bugs.
- Do not test getters, constants or the framework itself.
- The amount of testing follows from the risk: how likely and how expensive a mistake is.

### Questions

Question: What does it mean to test behavior and not implementation?
Answer: The test uses the public interface and checks the result or a visible effect. It does not look at private fields or count internal calls. Then I can rewrite the inside freely, and the test fails only when something changes for the users of the code.

Question: You fix a bug. What do you do about tests?
Answer: I first write a test that shows the bug and see it fail. Then I fix the code and see it pass. This proves that I found the real cause, and the test stays in the suite, so the bug cannot return without anybody noticing.

Question: Which code would you deliberately leave without tests of its own?
Answer: Code with no logic, such as getters, plain data classes and simple pass through methods, and code of a library. They have little that can break, and tests of larger parts run them anyway. I would also not invest in a prototype that will be thrown away.

Question: Your team has a rule that each class needs a test class. What do you think of it?
Answer: It gives a clear habit but ties the tests to the structure of the code. Splitting a class then forces a change of tests, although the behavior is the same. I prefer to test a unit of behavior, which may be one function or a few classes together, and to put the most effort where the risk is.

## Test driven development step by step
Usually people write code first and tests later, if there is time. **Test driven development** (TDD) turns this around: you write a small failing test, then the code that makes it pass, then you clean up. It sounds like more work. Many developers find that it makes the work calmer, because there is always one clear next step.

### Red, green, refactor

1. **Red**: write one small test for the next piece of behavior. Run it and see it fail for the reason that you expect.
2. **Green**: write the simplest code that makes it pass. It may be ugly.
3. **Refactor**: improve the structure of code and tests while everything stays green. Behavior does not change in this step.

Then start again. One round takes a few minutes.

### An example

We need a function that reads a duration such as `1h30m` and returns minutes. First, a list of cases on paper: `30m`, `2h`, `1h30m`, empty text, nonsense.

**Round 1.** The test: `minutes("30m")` is 30. It fails, because there is no function. The simplest code cuts off the last letter:

```python
def minutes(text):
    return int(text[:-1])


assert minutes("30m") == 30
print("round 1 green")
```

Output:
```text
round 1 green
```

This is clearly not finished. But there is no test yet that demands more, and the list on paper tells us what comes next.

**Round 2.** The next test: `minutes("2h")` is 120. It fails with 2. Now the unit matters:

```python
UNITS = {"h": 60, "m": 1}


def minutes(text):
    return int(text[:-1]) * UNITS[text[-1]]


assert minutes("30m") == 30
assert minutes("2h") == 120
print("round 2 green")
```

Output:
```text
round 2 green
```

**Round 3.** `minutes("1h30m")` is 90. The code fails with a `ValueError`, because `1h30` is no number. We need to go through the text piece by piece. **Round 4** adds the nonsense. After cleaning up, the result is this:

```python
import re

UNITS = {"h": 60, "m": 1}


def minutes(text):
    parts = re.findall(r"(\d+)([hm])", text)
    if not parts or "".join(n + unit for n, unit in parts) != text:
        raise ValueError(f"not a duration: {text!r}")
    return sum(int(n) * UNITS[unit] for n, unit in parts)


for text, expected in [("30m", 30), ("2h", 120), ("1h30m", 90)]:
    assert minutes(text) == expected
for bad in ("", "abc", "30", "5x30m"):
    try:
        minutes(bad)
        print("accepted", bad)
    except ValueError:
        pass
print("round 4 green")
```

Output:
```text
round 4 green
```

`findall` skips what does not fit, so `5x30m` would be read as 30 minutes. The line that joins the parts again and compares them with the text catches this. The idea for this check came from the test with `5x30m`. That is the real gain: thinking about examples **before** the code shows cases that you would otherwise overlook.

### What it is good for

- You use the function before it exists, so you design it from the side of the caller.
- Every line has a reason, since a test demanded it.
- You have seen each test fail.
- You always know where you are. If you break something, the last step was small, and you can undo it.

### When it fits badly

TDD needs a clear expectation. When you explore an unknown interface, try three layouts or do not know yet what is possible, write a quick experiment first, throw it away, and then begin with tests. Also, TDD does not find the requirement for you, and tests written first can be bad too. If they check internal steps, they will hurt you later in the same way.

**Behavior driven development** (BDD) extends the idea to the whole team. Developers, testers and business people first agree on examples in plain words, and these examples become tests.

> The step that people skip is the third. Without refactoring you collect working but messy code, and TDD gets the blame for it.

### Exercise

Develop `rank(score)` with TDD: 90 and more is `"gold"`, 50 to 89 is `"silver"`, less is `"none"`. In which order do you write the tests, and what is the simplest code after the first one?

### Solution

First test: `rank(20) == "none"`. The simplest code is `return "none"`. It looks like a joke, but it proves that the test, the import and the call work. Second test: `rank(50) == "silver"`, which demands the first `if`. Third: `rank(49) == "none"`. It passes at once, so break the code for a moment, for example with 49 as the limit, to see that the test can fail. Then 90 and 89 in the same way. Every test after the first settles one side of a boundary.

### Key points

- Red, green, refactor, in rounds of a few minutes.
- Write the simplest code that passes, and let the next test demand more.
- Refactor only when all tests are green.
- TDD fits clear rules well and unknown territory badly.

### Questions

Question: Describe the cycle of test driven development.
Answer: Write a small test for the next behavior and see it fail. Write the simplest code that makes it pass. Then improve the structure while all tests stay green. Repeat this in small steps until the list of cases is empty.

Question: Why is it important to see the test fail first?
Answer: It proves that the test can detect the missing behavior and that it fails for the expected reason. If it passes at once, either the behavior exists already or the test checks nothing, and I want to know which.

Question: When would you not use TDD?
Answer: When I do not know yet what the result should look like, for example while exploring a new library or trying a design. Then I write a quick experiment, learn from it, and start again with tests for the real version. For clear rules, parsers and bug fixes I like to write the test first.

Question: Does TDD guarantee good tests or a good design?
Answer: No. It gives fast feedback and makes me use the code before it exists, and this helps. But if I skip the refactoring step or check internal details, I still get messy code or brittle tests.

## Test data: builders, factories and golden files
A test for a discount needs an order. An order needs a customer, an address and three lines with products. Suddenly there are twenty lines of data for one line of check. The way you build this data decides whether people like working with your tests.

### Three ways that end badly

- **A copy of the data in each test.** When the order gets a new required field, eighty tests must change.
- **One big shared set for all tests**, for example "customer 7 has an unpaid order". Nobody dares to change it, because nobody knows who depends on it, and a reader of the test must look up what customer 7 is.
- **A copy of the production database.** It is large and slow, changes over time, and contains personal data of real people that has no place on developer machines.

### A factory with defaults

Write a function that builds a **valid** object with sensible defaults, and let the test change only what matters.

```python
from dataclasses import dataclass, replace


@dataclass(frozen=True)
class Order:
    customer: str
    country: str
    total: int
    paid: bool


VALID_ORDER = Order(customer="Any Name", country="DE", total=100, paid=True)


def an_order(**changes):
    return replace(VALID_ORDER, **changes)


def can_ship(order):
    return order.paid and order.country in {"DE", "FR", "IN"}


assert can_ship(an_order())
assert not can_ship(an_order(paid=False))
assert not can_ship(an_order(country="XX"))
print("passed")
```

Output:
```text
passed
```

Each test says in one line what is special about its order. If `Order` gets a new field, one default changes. `replace` also refuses a misspelled field name.

For larger structures some people write a **builder** with methods, such as `an_order().paid().with_line("pen", 3)`. In languages without named arguments this is very common. Libraries exist for both styles, and they can also create plausible names and addresses.

### Rules for good data

1. **Show the value that matters.** If the check expects 90, the test should contain the 100 and the 10 percent. A test that relies on a default hides the reason.
2. **Make unimportant values look unimportant**: "Any Name", not "Dr. Eleanor Whitfield".
3. **Use different values for different things.** If the price and the quantity are both 5, the test cannot notice when the code mixes them up.
4. **Unique values where the system needs them.** An email with a counter, `user1@example.com`, `user2@example.com`, avoids collisions between tests.
5. **Never use real personal data.** Use `example.com` for addresses, so that no mail can reach a real person.

### Golden files and snapshots

Sometimes the result is large: a report, a generated file, a page of HTML. You can store the correct output once in a file, and the test compares the new output with it. This is a **golden file** test, and in JavaScript tools it is called a **snapshot** test.

```python
import difflib


def report(rows):
    lines = [f"{name:<8}{amount:>6}" for name, amount in rows]
    return "\n".join(["Name    Amount", *lines])


golden = "Name    Amount\npen          2\nbook         9"
actual = report([("pen", 2), ("book", 90)])
for line in difflib.unified_diff(
    golden.splitlines(), actual.splitlines(), lineterm="", n=0
):
    print(line)
```

Output:
```text
--- 
+++ 
@@ -3 +3 @@
-book         9
+book        90
```

The difference shows exactly what changed. This is quick to write and covers a lot, but it has a weakness: such a test does not know what is **right**. It only knows what was there before. When twenty snapshots change, people press "update all" without reading. So keep the files small, put them under version control, review a change to them like code, and remove everything that differs from run to run, such as times and IDs, before you compare. For a rule that you can state in one sentence, write a normal check.

### Exercise

A test creates `an_order()` and checks that the tax is 19. It passes. What is wrong with it, and how do you write it better?

### Solution

A reader does not see where 19 comes from. It follows from two hidden defaults, the total of 100 and the country DE. If somebody changes a default for another test, this one fails without any visible reason. Write `tax(an_order(total=100, country="DE")) == 19`. Naming a value that equals the default is not superfluous, because it says "the check depends on this".

### Key points

- A factory builds a valid object, and the test names only what matters.
- State every value on which the expected result depends, even when it equals the default.
- Give different things different values, so that mix ups are visible.
- Golden files show changes in large outputs but do not know what is right.

### Questions

Question: How do you create test data for objects with many fields?
Answer: With a factory or builder that returns a valid object with defaults and lets the test override single fields. Each test then shows only what matters for it, and a new required field changes one place. I state the values that the expected result depends on, even if they match the default.

Question: Why not simply copy the production database for tests?
Answer: It contains personal data that must not be spread, it is big and slow, and it changes, so tests stop being repeatable. Tests need small data that they create themselves. For performance tests I would generate a large set or use a properly anonymized copy.

Question: What are snapshot tests good for, and what is their weakness?
Answer: They are good for large outputs such as generated files, where writing each check by hand is not practical, and they show every change. But they only compare with the past and do not know what is correct. If they are large or change often, people accept new versions without reading them.

Question: A test for an area calculation uses width 5 and height 5. What would you change?
Answer: I would use different values, such as 3 and 5. With equal values the test cannot notice when the code uses the width twice or mixes the two up.

## Adding tests to legacy code
You must change a function with 200 lines. It has no tests, its author left, and nobody knows all its effects. Changing it is dangerous without tests. But to write tests you would first have to change it, because it cannot be tested as it is. The way out is to take small steps in a certain order.

### Step 1: record what it does now

A **characterization test** describes what the code does today, right or wrong. You do not ask what it should do. You call it and write down the answer.

```python
def fee(kind, days):
    r = 0
    if kind == "book":
        r = 2
        if days > 14:
            r = r + (days - 14) * 1
    elif kind == "film":
        r = 5
        if days > 2:
            r = r + days * 3
    return r


for kind in ("book", "film", "game"):
    print(kind, [fee(kind, days) for days in (0, 2, 3, 14, 15)])
```

Output:
```text
book [2, 2, 2, 2, 3]
film [5, 5, 14, 47, 50]
game [0, 0, 0, 0, 0]
```

Choose the inputs from the code: each `if` gives you a boundary. A coverage tool shows which lines no input has reached yet. Then turn this output into checks.

Look at `film` with 3 days: 14. The whole period is charged and not only the days beyond two, unlike for books. Is this a bug? Perhaps. But customers may be billed like this for years, and other systems may rely on it. So first write a test that keeps the 14, make a note, and **ask**. Do not change behavior and structure in one step.

### Step 2: find a seam

A **seam** is a place where you can change what the code does without editing it at that place. Legacy code is hard to test because it calls a database or a service in its middle. You need a seam there. A typical move with little risk is this one:

```python
class Reminder:
    def run(self, loan):
        if loan["days"] > 14:
            self._send(loan["email"], "Please return your book")

    def _send(self, to, text):
        raise RuntimeError("this would send a real mail")


class TestableReminder(Reminder):
    def __init__(self):
        self.sent = []

    def _send(self, to, text):
        self.sent.append(to)


reminder = TestableReminder()
reminder.run({"days": 15, "email": "a@example.com"})
reminder.run({"days": 14, "email": "b@example.com"})
print(reminder.sent)
```

Output:
```text
['a@example.com']
```

Before, the code that sends stood in the middle of `run`. Moving these lines into their own method is a tiny change that an editor can do by itself. A subclass in the test then replaces the method. This is not beautiful, and it does not have to be. It is a bridge that allows you to test. Later you can pass in a mailer object properly.

Another seam is a new parameter with a default: `def run(self, loan, now=None)`. Old callers do not notice it, and the test supplies its own value.

### Step 3: add new behavior outside of the mess

If you have no time to bring the big function under test, write the new part as a **new function**, with tests, and call it from one line of the old code. The old part does not get better, but it does not get worse, and the new part is clean.

### Step 4: clean up in small moves

With tests in place, give names to things, split functions and remove repetition. Do one move, run the tests, commit. If a test turns red, undo and take a smaller step. Do not try to rewrite everything at once. The old code contains answers to problems that nobody remembers, and a rewrite loses them.

### Where to begin

Not with the ugliest file, but with the one that you must change now. Code that never changes does no harm. Over time, tests then grow where the work happens.

### Exercise

You must add a "late fee is at most 20" rule to `fee`. The function has no tests. List your steps.

### Solution

1. Write characterization tests with the table above, including `film` with 3 days, and see them pass.
2. Ask whether the limit counts for the late part or for the whole fee, and for all kinds.
3. Write a failing test for the limit, such as a book after 60 days, and tests on both sides of the boundary.
4. Add the rule. All old tests except those above the limit must stay green.
5. Clean up, for example with one function for each kind. Report the strange calculation for films as a separate question.

### Key points

- Characterization tests record what the code does today, even if it looks wrong.
- A seam lets a test replace a dangerous part with a small and safe change.
- Never change structure and behavior in the same step.
- Begin where you must change something, not where it is ugliest.

### Questions

Question: You must change a large function that has no tests. What do you do first?
Answer: I write characterization tests that record the present behavior for inputs that reach each branch. If the function calls something dangerous, I first add a small seam, for example by moving that call into its own method. Then I write a failing test for the new behavior and make the change.

Question: While writing tests for old code you find something that looks like a bug. Do you fix it at once?
Answer: No. I keep the present behavior in the test, mark it and ask, because users or other systems may depend on it. If it is a bug, I fix it as a separate change with its own test, so that a cleanup never hides a change in behavior.

Question: What is a seam?
Answer: It is a place where the behavior of the code can be replaced without editing that place itself, for example a parameter, an overridable method or an injected object. In legacy code I create seams to keep the database or the mail service out of the tests.

Question: Management offers you six months to rewrite an old system from scratch. What do you think about?
Answer: Old code contains many decisions that are written down nowhere, and a rewrite loses them while both versions need care. I would rather put tests around the parts that change, replace them piece by piece and keep releasing. A complete rewrite only makes sense if the old technology cannot be continued.
