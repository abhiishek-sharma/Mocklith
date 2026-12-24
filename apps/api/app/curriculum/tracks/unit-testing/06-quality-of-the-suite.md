---
title: How good are the tests?
level: advanced
---

## Coverage and mutation testing
You have 400 tests. Are they good? Two tools give an answer, each to a different question. **Coverage** says which code the tests have run. **Mutation testing** says whether the tests would notice a mistake in that code.

### Kinds of coverage

| Kind | Counts |
|---|---|
| Line or statement | lines that ran at least once |
| Branch | each `if` that was true once and false once |
| Condition | each part of a combined condition, true and false |
| Path | every way through the function, which quickly becomes impossible |

Line coverage can miss something obvious:

```python
# pricing.py
def price(total, member):
    fee = 5
    if member:
        fee = 0
    return total + fee
```

One test, `price(50, True) == 50`, runs every line. Line coverage is 100 percent, although nobody has ever checked a customer who is not a member. **Branch coverage** notices this. With coverage.py for Python:

```bash
coverage run --branch -m unittest
coverage report -m
```

```text
Name         Stmts   Miss Branch BrPart  Cover   Missing
--------------------------------------------------------
pricing.py       5      0      2      1    86%   4->6
```

`4->6` means: the jump from line 4 directly to line 6, so the case in which the condition is false, was never taken. Turn branch coverage on. It costs almost nothing.

### What the number says

**Low** coverage reliably shows something: this code has no test. That is its best use. Open the report, look at the red lines, and ask of each whether it matters.

**High** coverage says little. A test without a single check still covers code. That is why a strict target such as "90 percent or no merge" often backfires: people write tests that run code and check nothing, or they test getters and leave the difficult module alone. More useful rules are that new and changed lines are covered, and that the number does not fall. Exclude generated code from the count, not difficult code.

### Mutation testing

This technique makes small changes to your code, such as `>=` into `>`, `+` into `-` or `True` into `False`. Each changed copy is a **mutant**. The tests run against each mutant. If a test fails, the mutant is **killed**, and this is good. If all pass, the mutant **survives**: you can break the code at this place and nobody notices.

The idea fits into a small program:

```python
import ast

SOURCE = """
def can_rent(age, licence_years):
    return age >= 21 and licence_years >= 2
"""


def suite(can_rent):
    return (
        can_rent(30, 5) is True
        and can_rent(20, 5) is False
        and can_rent(21, 5) is True
        and can_rent(30, 0) is False
    )


def mutants():
    tree = ast.parse(SOURCE)
    count = sum(isinstance(node, ast.Compare) for node in ast.walk(tree))
    for index in range(count):
        tree = ast.parse(SOURCE)
        compares = [n for n in ast.walk(tree) if isinstance(n, ast.Compare)]
        compares[index].ops = [ast.Gt()]
        yield ast.unparse(tree.body[0].body[0]), tree


for text, tree in mutants():
    space = {}
    exec(compile(tree, "mutant", "exec"), space)
    print("SURVIVED" if suite(space["can_rent"]) else "killed  ", text)
```

Output:
```text
killed   return age > 21 and licence_years >= 2
SURVIVED return age >= 21 and licence_years > 2
```

`ast` reads the source as a tree, and the program changes one comparison at a time. The case with age 21 kills the first mutant. For the licence there is no test at exactly 2 years, so the second mutant survives. Coverage was 100 percent, and yet there is a gap at a boundary. Add `can_rent(30, 2) is True`, and it is closed.

### Living with it

Real tools do this for you: Stryker for JavaScript, TypeScript and C#, PIT for Java, mutmut for Python. The share of killed mutants is the **mutation score**. Two things limit it. It is slow, because the suite runs again for each mutant, so use it on important modules or only on changed lines, for example at night. And some mutants change nothing that could be observed. These **equivalent mutants** can never be killed, so 100 percent is no sensible goal. Read the survivors as a list of questions, not as a grade.

### Exercise

The function `def larger(a, b): return a if a > b else b` has the tests `larger(5, 3) == 5` and `larger(2, 8) == 8`. A tool changes `>` into `>=`, and the mutant survives. Which test do you add?

### Solution

None. If `a` equals `b`, both versions return the same value, whether it comes from `a` or from `b`. For numbers no test can see a difference, so this is an equivalent mutant. Mark it as such and go on. It would be another matter if the function returned objects and the promise were "the first one wins when they are equal".

### Key points

- Coverage reliably shows untested code, but high coverage does not prove good tests.
- Branch coverage finds an `if` whose other side was never taken.
- A strict coverage target leads to tests that check nothing.
- A surviving mutant shows a change of the code that no test notices.

### Questions

Question: What does 100 percent line coverage tell you?
Answer: Only that each line ran at least once during the tests. It does not say that the results were checked, that both sides of each condition were tried or that boundaries were tested. I use coverage to find untested code, not to prove quality.

Question: What is the difference between line coverage and branch coverage?
Answer: Line coverage counts executed lines. Branch coverage also asks whether each condition was once true and once false. An if without an else can reach full line coverage with one test, while branch coverage shows that the other case is missing.

Question: How does mutation testing work, and what does a surviving mutant mean?
Answer: A tool makes small changes to the code and runs the tests against each changed version. If all tests still pass, the mutant survived, which means that nobody checks this detail, often a boundary. Then I add a test, unless the change makes no difference in behavior at all.

Question: Your manager wants to require 95 percent coverage. What do you suggest instead?
Answer: I would suggest that new and changed code must be covered with branch coverage on, and that the total may not fall. For the riskiest modules I would add mutation testing. A high fixed number makes people write tests without checks, which costs time and gives false safety.

## Property based testing
You choose examples by thinking, and so you find the mistakes that you can think of. **Property based testing** takes another way. You state a rule that must hold for **every** input, and a tool creates hundreds of inputs and tries to break the rule. It is good at finding the strange cases: the empty text, the letter with an accent, the list with two equal items.

### From examples to properties

An example says: `sort([3, 1, 2])` is `[1, 2, 3]`. Properties say: for every list, the result is in order, and it has the same items as before. You do not need to know the exact result, and yet a wrong sort function cannot pass.

Here is a small generator with a loop. The function under test packs a text by counting repeated letters: `aaab` becomes `3a1b`.

```python
import random
import re


def pack(text):
    out, i = "", 0
    while i < len(text):
        j = i
        while j < len(text) and text[j] == text[i]:
            j += 1
        out += f"{j - i}{text[i]}"
        i = j
    return out


def unpack(packed):
    return "".join(int(n) * c for n, c in re.findall(r"(\d+)(\D)", packed))


rng = random.Random(1)
for _ in range(500):
    text = "".join(rng.choices("ab1", k=rng.randint(0, 6)))
    if unpack(pack(text)) != text:
        print("broken for a text with a digit:", "1" in text)
        break
print(pack("a1"), "->", unpack(pack("a1")))
```

Output:
```text
broken for a text with a digit: True
1a11 -> a
```

The property is a **round trip**: packing and unpacking must return the original text. Tests with letters pass for years. The generator also tries digits and breaks the format in no time, because `1a11` cannot be read back correctly.

### Where properties come from

| Pattern | Example |
|---|---|
| Round trip | read what you wrote, decode what you encoded |
| Something stays the same | sorting keeps all items, a transfer keeps the total amount of money |
| Doing it twice changes nothing more | cleaning up a text two times is the same as once |
| Compare with a simple version | the fast search finds the same as a slow loop |
| A limit | a discount is never larger than the price |
| It never crashes | the parser returns a result or a clear error for any text |

The comparison with a simple or an old version is a strong tool for refactoring: feed both with the same random inputs, and they must agree.

### Real libraries

In practice you use a library: Hypothesis for Python, fast-check for JavaScript and TypeScript, jqwik for Java, QuickCheck for Haskell, where the idea comes from. A Hypothesis test looks like this:

```python
from hypothesis import given, strategies as st


@given(st.lists(st.integers()))
def test_sort_keeps_all_items(items):
    result = my_sort(items)

    assert len(result) == len(items)
    assert all(a <= b for a, b in zip(result, result[1:]))
    assert all(result.count(x) == items.count(x) for x in items)
```

`given` calls the test many times, with lists from the **strategy** `st.lists(st.integers())`. The library does two things that a simple loop does not. It prefers nasty values, such as empty lists, zeros and very large numbers. And it **shrinks**: when it has found a failing input with 40 items, it removes and reduces as long as the test still fails, and shows you the smallest one, for example `[0, 0]`. That is often as good as a diagnosis. It also remembers the failing input and tries it first in the next run.

### Limits and good habits

- Some rules cannot be expressed without writing the function a second time. Then use examples.
- Weak properties find nothing. "The result is a list" is always true.
- If the generator rarely creates interesting inputs, the test looks strong and is not. Look at a few generated values. If you search for a word in a random text, it will almost never be there, so build the text around the word.
- When a random input finds a bug, add it as an ordinary example test too. That documents the case and always runs.

Property tests do not replace examples. An example explains the behavior to a reader, and a property searches the corners. Together they are strong.

### Exercise

`split_bill(cents, people)` splits an amount into whole cents. Name three properties, and check them with a simple loop.

### Solution

```python
def split_bill(cents, people):
    share, rest = divmod(cents, people)
    return [share + 1] * rest + [share] * (people - rest)


for cents in range(200):
    for people in range(1, 12):
        parts = split_bill(cents, people)
        assert sum(parts) == cents
        assert len(parts) == people
        assert max(parts) - min(parts) <= 1
print(split_bill(100, 3))
```

Output:
```text
[34, 33, 33]
```

No cent is lost, everybody has a part, and nobody pays more than one cent extra. For such small ranges you can even try all inputs instead of random ones.

### Key points

- A property is a rule that holds for every valid input, and the tool searches for an input that breaks it.
- Round trips, things that stay the same and comparison with a simple version are the most useful patterns.
- Libraries shrink a failing input to the smallest one.
- Keep examples as well, because they explain the behavior.

### Questions

Question: What is property based testing?
Answer: Instead of single examples I state a rule that must hold for all inputs, such as that decoding an encoded value returns the original. A library generates many inputs, tries to break the rule and reduces a failing input to a minimal one. It finds cases that nobody thought of.

Question: Name some properties for a function that sorts a list.
Answer: The result is in order, it has the same length, and each item appears as often as before. Sorting the result again changes nothing. I can also compare the result with that of the built-in sort function.

Question: What is shrinking, and why does it matter?
Answer: After finding a failing input, the library makes it smaller step by step as long as the test still fails. So I get a list with two items instead of forty. A small case usually shows the cause directly.

Question: When is an example test better than a property test?
Answer: When the rule can only be stated by writing the function again, or when a certain case is agreed in the requirement, such as the price of one known order. Examples are also easier to read as documentation. I use both.

## Finding and fixing flaky tests
A **flaky test** passes and fails although nothing in the code has changed. One such test in a suite of a thousand does not look serious. But if each of 200 tests fails by chance once in 1000 runs, almost every fifth build is red for no reason. People stop reading failures, and then a real one goes through as well.

```python
for tests, rate in ((1, 0.001), (200, 0.001), (1000, 0.001)):
    green = (1 - rate) ** tests
    print(f"{tests} tests: {100 * (1 - green):.0f}% of builds are red")
```

Output:
```text
1 tests: 0% of builds are red
200 tests: 18% of builds are red
1000 tests: 63% of builds are red
```

### Causes

| Cause | Typical sign | Cure |
|---|---|---|
| Waiting too short or not at all | fails on slow machines | wait for the condition, not for a fixed time |
| Order of tests | fails only in the full run | fresh data for each test |
| Shared resources in parallel runs | fails only with several workers | own port, folder, database and user for each |
| Time and time zone | fails at night, at the end of a month | fixed clock |
| Random values without a seed | rare and different failures | fixed seed, or print it |
| No defined order | two items are swapped | sort before you compare |
| Outside services | many tests fail together | replace the service |
| A real race in the product | fails under load | fix the product |

The last line matters most. A flaky test is sometimes the only witness of a real bug. "It is only flaky" is a guess until you know the cause.

### Finding the cause

1. **Collect the failures.** Look at ten failed runs. Is it always the same line and the same message? At which time, on which machine, after which test?
2. **Make it fail more often.** Run the test a hundred times in a loop. Run it with other tests in parallel, with random order, with a slower processor, at another date.
3. **Change one thing at a time** until you can switch the failure on and off. Then you have the cause.
4. **Repair it, and prove it** with the same loop. If it failed 8 times in 100 before, and now 0 times in 500, you can believe it.

A race can be made visible with a small pause at the critical place:

```python
import threading
import time


class Counter:
    def __init__(self):
        self.value = 0
        self.lock = threading.Lock()

    def add(self):
        value = self.value
        time.sleep(0.01)
        self.value = value + 1

    def add_safely(self):
        with self.lock:
            self.add()


def run(method):
    counter = Counter()
    threads = [threading.Thread(target=getattr(counter, method)) for _ in range(5)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    return counter.value


print("lost updates:", run("add") < 5)
print("with a lock:", run("add_safely"))
```

Output:
```text
lost updates: True
with a lock: 5
```

Without the pause the fault may appear once in many thousand runs. With it, threads read the old value at the same time nearly always. A pause as a **tool for searching** is good. A pause as a repair is not. `sleep(2)` in a test makes it slower and still fails when the machine needs 2.1 seconds.

### Retries and quarantine

Many tools can run a failed test again and report success if it passes the second time. This keeps the team working, but it hides problems. If you use retries, record each test that needed one and treat the list as work to do.

**Quarantine** means that a flaky test leaves the set that can block a merge. It still runs, and somebody has the task to repair it by a certain date. If nobody does it, delete the test and say openly that this function is now unprotected. That is more honest than a test that everybody ignores.

### Exercise

A test creates a booking for "tomorrow" and expects the price of a weekday. It fails twice a week. Explain, and repair it.

### Solution

"Tomorrow" is a Saturday when the test runs on Friday and a Sunday when it runs on Saturday, and then the weekend price is used. The function is right, and the test has a hidden input: the date of today. Use fixed dates, for example a known Tuesday, and add a second test for a known Saturday. Now both prices are tested every day, which is better than before.

### Key points

- A flaky test destroys trust in the whole suite, so treat it as a bug.
- Make it fail more often, change one thing at a time and prove the repair with many runs.
- Usual causes are missing waits, shared state, the clock and parallel runs.
- The cause can be a real race in the product, and retries would hide it.

### Questions

Question: What is a flaky test, and why is it harmful?
Answer: It passes and fails without any change in the code. It wastes time with repeated runs, and above all people get used to ignoring red builds, so real failures slip through. It may also point to a real race in the product.

Question: How do you investigate a test that fails about once in fifty runs?
Answer: I compare several failed runs to find a pattern, then I run the test in a loop, in parallel, in random order or on a slow machine to make it fail more often. When I can switch the failure on and off by changing one thing, I know the cause. After the repair I run it several hundred times.

Question: Is it fine to add automatic retries for flaky tests?
Answer: Only as a temporary help, with every retry recorded and worked on. A retry hides the cause, and this may be a real fault that users will meet. It also makes the build slower.

Question: Somebody fixed a flaky test by adding a pause of three seconds. What do you say in the review?
Answer: The pause makes each run three seconds slower and still fails when the system is slower than that. The test should wait for the condition that it needs, checking again until it is true or a time limit is reached. Then it continues at once on fast machines and is stable on slow ones.

## A test strategy and tests in the build
Single tests are a skill. Deciding for a whole product which tests exist, who writes them and when they run is a **test strategy**. Senior candidates are asked about it, and small teams need it too, even if it fits on one page.

### Begin with the risks

Ask what would hurt: customers cannot pay, data is lost, somebody sees the data of others, the system falls over on the busiest day. For each risk, choose the cheapest measure that lowers it. That is not always a test. It may be a type system, a review, a unique key in the database, a limit, an alarm or a quick way back.

| Risk | Measure |
|---|---|
| Wrong prices | many unit tests, property tests, review by the business |
| Broken queries after a migration | integration tests with the real engine |
| Partner changes the interface | contract tests, alarm on errors |
| Customers cannot pay | end to end test, and a check in production every few minutes |
| Too slow under load | load test before large events, limits |
| Data of others is visible | tests for every permission, security review |

### Shift left

The later a bug is found, the more it costs. **Shift left** means moving checks to an earlier moment: talk about examples before the code, run a linter and types in the editor, run unit tests before each push. Testers then join at the beginning of a task and not only at its end. It does not mean that nobody looks at the product at the end.

### Stages in the build

A build pipeline runs the cheap checks first, so that most mistakes are reported within a few minutes:

```text
push      format, types, unit tests                     2 to 5 minutes
merge     integration, contract tests, a few end to end  5 to 15 minutes
release   smoke test on staging                          minutes
night     full end to end, mutation, security, load      as long as needed
after     smoke test and monitoring in production        always
```

Some rules make this work:

- **Red means stop.** Nobody merges on top of a failing main branch. Repair it or undo the change.
- **The same commands run on the laptop and on the server**, so that a failure can be repeated.
- **Fast feedback is a feature.** If the first stage takes more than about ten minutes, people start something else and lose their thread. Measure the slowest tests, run in parallel, and run only the affected parts when your tool can work them out.
- **Artifacts**: reports, screenshots and logs are kept, so that nobody has to guess.

### Testing in production

Some problems exist only there: real data, real load, real devices. That is why a strategy continues after the release:

- **Canary release**: 5 percent of the users get the new version first, and you compare the errors.
- **Feature flags**: a function can be switched off without a new release.
- **Synthetic checks**: a robot signs in and buys a test product every few minutes.
- **Monitoring** with alarms on what users feel: errors, slowness, fewer orders than usual.

This is no excuse for skipping the tests before. It is the net under them.

### Who tests?

In most teams developers write unit and integration tests, because they know the code. Testers bring another view: they ask what the requirement forgot, explore, take care of the end to end level and the test environment, and advise developers. A wall between "we build" and "they test" makes both sides slower. Quality belongs to the whole team.

### Measuring

Useful numbers: how many bugs customers find that tests should have found, how long from push to result, how many builds fail without a reason, how quickly a problem in production is repaired. Weak numbers: the count of tests, or the count of bugs per tester. People optimize what is measured, and these two are easy to increase without any use.

### Exercise

A team of six builds a booking system. It has 40 unit tests, 300 browser tests that take two hours, and one release per month. Suggest a plan for the next three months.

### Solution

First month: find the ten journeys that matter, make them stable, and let them run on every merge. Repair or remove the flaky ones. Second month: when a browser test checks a rule, write unit or integration tests for this rule and delete the browser test. All new code comes with tests at the lowest useful level. Third month: with a build of about 15 minutes, release weekly, with a smoke test and a switch to go back. Watch the bugs found by customers. If their number stays the same or falls while the build is much faster, the plan works.

### Key points

- A strategy starts with risks and chooses the cheapest measure for each.
- Cheap and fast checks run first, slow ones later or at night.
- Red means stop, and every failure can be repeated on a laptop.
- Monitoring, canary releases and switches continue testing in production.

### Questions

Question: How would you create a test strategy for a new product?
Answer: I collect the main risks with the team, estimate their likelihood and damage, and choose for each the cheapest measure at the lowest level that catches it. Then I decide which checks run on push, on merge, at night and after the release, and who owns them. I review the plan when bugs show us where it was wrong.

Question: What does shift left mean?
Answer: Finding mistakes earlier: discussing examples before the code is written, checking types and style in the editor, running unit tests on every push, and including testers from the start. Early mistakes are cheaper to fix because the change is small and still in everyone's mind.

Question: Is testing in production a bad practice?
Answer: Not if it is planned. Canary releases, feature flags, synthetic checks and monitoring find problems that no test environment has, such as real load and real data. It becomes bad when it replaces the tests before the release or when users pay for the experiment.

Question: The build takes 45 minutes. How do you speed it up?
Answer: I measure first. Then I run the cheap checks at the beginning, run tests in parallel, and move checks from slow browser tests to lower levels. Expensive setup is prepared once, such as a ready image, and rare heavy tests move to the night. I also delete tests that repeat each other.
