---
title: Test case design and testing by hand
level: basic
---

## Equivalence classes and boundary values
A form accepts a quantity from 1 to 100. You cannot test every number, and with text or dates the number of possible inputs has no useful limit. You need a few inputs that together find most mistakes. Two old and simple techniques give you these inputs. They work for a unit test and for a tester at a keyboard.

### Equivalence classes

Divide the possible inputs into groups that the program should treat **in the same way**. Such a group is an **equivalence class**. If one value of a group works, the others probably work too, so one example for each group is enough.

For the quantity from 1 to 100:

| Class | Example | Expected |
|---|---|---|
| valid, 1 to 100 | 40 | accepted |
| too small | -7 | rejected |
| too large | 500 | rejected |
| no number | `abc` | rejected |
| nothing | empty field | rejected |
| a fraction | 2.5 | rejected, or a rule must say so |

Look at the last row. Finding classes often finds questions that the requirement does not answer. That alone is worth the work, because a question costs less before the code is written.

Test each invalid class alone. If you send `-7` as the quantity and a wrong postal code in the same request, the program may stop at the first error, and you never learn whether the second check works.

### Boundary values

Mistakes gather at the edges of the classes. A programmer writes `<` instead of `<=`, or counts from 0 instead of 1. A value from the middle never finds this. So test the **boundaries**: the last value inside and the first value outside.

```python
def accepts(quantity):
    return 1 < quantity <= 100


cases = [(0, False), (1, True), (100, True), (101, False), (40, True)]
for quantity, expected in cases:
    actual = accepts(quantity)
    print(quantity, "ok" if actual == expected else "WRONG")
```

Output:
```text
0 ok
1 WRONG
100 ok
101 ok
40 ok
```

The bug, `1 < quantity`, shows only at 1. The test with 40 passes. For a range with two limits you get four values: 0, 1, 100 and 101. This is called two value boundary testing. Three value testing adds the neighbor on the inner side, 2 and 99, for code where a mistake is expensive.

### Edges that are not in the requirement

Some boundaries come from the way computers work, not from the text of the requirement. Keep this list and go through it for every input:

- **Numbers**: 0, 1, -1, the largest value that the type can hold, a very small fraction.
- **Text**: empty, one character, only spaces, spaces at the ends, the maximum length and one more, letters with accents, right to left text, emoji, quotes.
- **Lists**: empty, one item, two items, duplicates, already sorted, sorted backward.
- **Dates**: the last day of a month, February 29, December 31, the days when the clocks change, two time zones.
- **Files**: missing, empty, very large, without permission, with the wrong format.

Zero, one and many is the shortest version of this list. It finds a surprising number of mistakes.

### How it looks in a test

Put the cases into a table. Each row is a class or a boundary, and a new case costs one line.

```python
def shipping(total):
    if total < 0:
        raise ValueError("total must not be negative")
    return 0 if total >= 50 else 5


table = [
    ("empty order", 0, 5),
    ("just below the limit", 49, 5),
    ("exactly the limit", 50, 0),
    ("just above the limit", 51, 0),
]
for name, total, expected in table:
    assert shipping(total) == expected, name
print(len(table), "cases passed")
```

Output:
```text
4 cases passed
```

Frameworks have support for such tables, for example `parametrize` in pytest, `@ParameterizedTest` in JUnit and `test.each` in Jest. They report every row as its own test, so one failure does not hide the others.

### Exercise

A password must have 8 to 64 characters and at least one digit. List the classes and boundaries, and choose a small set of test inputs.

### Solution

The length has three classes: too short, valid and too long. The boundaries are 7, 8, 64 and 65 characters. The digit has two classes: with and without. Then there is the empty field.

- 8 characters with a digit: accepted.
- 64 characters with a digit: accepted.
- 7 characters with a digit: rejected because of the length.
- 65 characters with a digit: rejected because of the length.
- 12 characters without a digit: rejected because of the digit.
- Empty: rejected.

Each rejected input breaks only one rule. Also ask: do spaces count, and is `é` one character or two bytes?

### Key points

- An equivalence class is a group of inputs that the program should treat alike, and one example of each is enough.
- Off by one mistakes are found only at the boundaries, so test the last value inside and the first outside.
- Test one invalid class at a time, or the first error hides the others.
- Think of zero, one and many, and of empty, long and unusual text.

### Questions

Question: A field accepts ages from 18 to 60. Which values do you test?
Answer: The boundaries 17, 18, 60 and 61, and one ordinary value such as 35. Then the invalid classes: empty, text, a negative number and a fraction. The boundaries find mistakes such as using greater than instead of at least.

Question: What is equivalence partitioning, and why is it useful?
Answer: You divide the inputs into groups that the program should treat in the same way and test one value from each group. This cuts endless inputs down to a few without losing much, because values in one group usually follow the same path through the code.

Question: Why should a negative test contain only one invalid value?
Answer: Programs often stop at the first problem. If two values are wrong, the first check rejects the input and the second check may be missing without anybody noticing. With one invalid value you know which rule caused the rejection.

Question: Your tests for a range pass with 5, 50 and 95, but customers report a bug at 100. What went wrong with the test design?
Answer: All three values come from the middle of the same class, so they check the same thing three times. The mistake is at the boundary. Two of these tests should be replaced by 100 and 101, and the lower limit needs the same treatment.

## Decision tables and combinations
Boundaries help with one input at a time. Many rules depend on several conditions together: members get free shipping, but not for furniture, except during a sale. When you test such rules from memory, you forget combinations. A decision table lists them all.

### Building a decision table

Write the conditions as rows at the top, the actions below, and one column for each combination. Two conditions with yes and no give four columns, three give eight. Here is a shop with this rule: an order ships free if the customer is a member or if the total is at least 50. Furniture never ships free.

| Rule | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| Furniture | yes | no | no | no | no |
| Member | any | yes | yes | no | no |
| Total at least 50 | any | yes | no | yes | no |
| Ships free | no | yes | yes | yes | no |

Three conditions give eight combinations, but here there are five columns. If the order contains furniture, the other conditions do not matter, so four columns become one with "any". Do this only when the code can really ignore the other values. If you are not sure, keep the full table.

Each column becomes a test:

```python
def ships_free(furniture, member, total):
    return not furniture and (member or total >= 50)


rules = [
    # furniture, member, total, expected
    (True, True, 80, False),
    (False, True, 80, True),
    (False, True, 20, True),
    (False, False, 80, True),
    (False, False, 20, False),
]
for furniture, member, total, expected in rules:
    assert ships_free(furniture, member, total) is expected
print(len(rules), "rules hold")
```

Output:
```text
5 rules hold
```

The table is useful before any code exists. Show it to the person who made the rule and ask about each column. People often answer one of them with "oh, we never thought of that". Look also for two columns with the same conditions and different results, because then the requirement contradicts itself.

### When there are too many combinations

Suppose a web shop must work with 3 browsers, 3 languages, 3 payment methods and 2 kinds of customer. This makes 54 combinations. Usually no rule connects them. You only fear that some of them do not work together.

Experience shows that most such faults are caused by one value or by **two** values together, for example one browser with one payment method. Faults that need four special values at once are rare. So **pairwise testing** chooses a small set of combinations in which every pair of values appears at least once.

```python
from itertools import combinations, product

options = {
    "browser": ["chrome", "firefox", "safari"],
    "language": ["en", "ar", "de"],
    "pay": ["card", "bank", "voucher"],
}
names = list(options)


def pairs(case):
    return {((a, case[a]), (b, case[b])) for a, b in combinations(names, 2)}


every_case = [dict(zip(names, row)) for row in product(*options.values())]
missing = set().union(*(pairs(case) for case in every_case))
chosen = []
while missing:
    best = max(every_case, key=lambda case: len(pairs(case) & missing))
    chosen.append(best)
    missing -= pairs(best)

print(len(every_case), "combinations,", len(chosen), "chosen")
```

Output:
```text
27 combinations, 10 chosen
```

The program repeats one step: take the case that contains most of the missing pairs. Ten cases contain every pair at least once, instead of 27. (Nine would be the best possible here. A simple method like this one comes close.) The saving grows quickly with more options. In practice you use a ready tool for this, not your own script.

Add special cases to such a set by hand. If you know that one combination is used by most of your customers, or that it broke before, test it in any case. And do not use pairwise testing for real rules like the shipping rule above. There you know that conditions work together, so you need the full decision table.

### Which technique for which problem

| Situation | Technique |
|---|---|
| One value with limits | classes and boundaries |
| A rule with several conditions | decision table |
| Many independent settings | pairwise testing |
| Something that has a status and changes it | state transitions, in the next lesson |

### Exercise

A cinema gives a reduced price to children under 14 and to students with a valid card. There is no reduction on Fridays. Build a decision table with as few columns as possible.

### Solution

| Rule | 1 | 2 | 3 | 4 |
|---|---|---|---|---|
| Friday | yes | no | no | no |
| Under 14 | any | yes | no | no |
| Student with a valid card | any | any | yes | no |
| Reduced price | no | yes | yes | no |

Friday decides alone, so its other conditions are "any". A child gets the reduction with or without a card. Add the boundaries of the age, 13 and 14, as separate cases. A good question for the owner: is a student with an expired card treated like a visitor with no card?

### Key points

- A decision table lists every combination of conditions and the result of each.
- Merge columns only when a condition truly does not matter.
- Pairwise testing covers every pair of values with few cases, for settings that do not depend on each other.
- Use the full table for real business rules, and pairwise for compatibility.

### Questions

Question: When do you use a decision table?
Answer: When a result depends on several conditions together, such as discounts, permissions or insurance rules. The table shows every combination, so none is forgotten, and it reveals gaps and contradictions in the requirement before any code is written.

Question: Four settings have three values each. That makes 81 combinations. How do you test them with little time?
Answer: If the settings are independent, I use pairwise testing, which covers every pair of values with about nine to a dozen cases, because most faults come from one or two values. I add the combinations that most customers use and those that failed before. If a rule connects the settings, I would test that rule with a decision table.

Question: How many columns does a full decision table with four yes or no conditions have?
Answer: Two to the power of four, so sixteen. Columns can be merged when one condition decides the result alone, but only if the program can really ignore the other values.

## State transitions, error guessing and exploratory testing
Some bugs do not depend on one input. They depend on what happened **before**. An order can be cancelled when it is new, but not when it has been shipped. A login works, but not after three wrong passwords. To test such things, think in states.

### State transition testing

List the **states**, the **events** and what each event does in each state. A table is better than a drawing, because it also has a cell for the events that should not be possible.

| State | pay | ship | cancel |
|---|---|---|---|
| new | paid | not allowed | cancelled |
| paid | not allowed | shipped | cancelled |
| shipped | not allowed | not allowed | not allowed |
| cancelled | not allowed | not allowed | not allowed |

Four allowed transitions and eight that must be refused. Teams usually test the four and forget the eight. That is where double payments and refunds for shipped goods come from.

```python
MOVES = {
    ("new", "pay"): "paid",
    ("new", "cancel"): "cancelled",
    ("paid", "ship"): "shipped",
    ("paid", "cancel"): "cancelled",
}


def change(state, event):
    if (state, event) not in MOVES:
        raise ValueError(f"cannot {event} an order that is {state}")
    return MOVES[state, event]


refused = 0
for state in ("new", "paid", "shipped", "cancelled"):
    for event in ("pay", "ship", "cancel"):
        try:
            change(state, event)
        except ValueError:
            refused += 1
print(refused, "transitions refused")
```

Output:
```text
8 transitions refused
```

There are levels of thoroughness. Visit every state at least once. Better, use every allowed transition once. Better still, try every event in every state. For important flows also test whole paths, such as new, paid, cancelled, and then an attempt to ship.

### Error guessing

Experienced testers find many bugs because they know where bugs like to live. You can write this experience down and use it:

- Do the same thing twice: press the button two times, open the same link again.
- Go back with the browser and send the form again.
- Do two things at the same time in two windows.
- Cut the network in the middle of an action.
- Leave the page open until the session ends, then continue.
- Paste a very long text, or a text with quotes and `<b>`.
- Change a value while another person has the old one open.

Add every bug that your team has had to the list. A program that failed once at some place tends to fail there again.

### Exploratory testing

A written test case tells you what to do and what to expect. It finds what its author thought of. **Exploratory testing** works differently: you learn about the program, design tests and run them at the same time. What you see decides what you try next. It finds the bugs that nobody had imagined.

It is not random clicking. Work in **sessions** with a goal:

1. Choose a mission, for example "explore how discounts and refunds work together".
2. Set a time, such as 60 minutes, without interruption.
3. Take notes: what you tried, what you saw, questions, bugs.
4. At the end, report in a few sentences what you covered and what is still open.

Afterward, turn the important findings into permanent automated tests. That way people do what people do well, which is to notice that something is strange, and the machine does the repetition.

### Exercise

A door has a keypad. The code opens it. After three wrong codes in a row, it locks for five minutes. List the states and events, and name four tests that a beginner would forget.

### Solution

States: closed with 0, 1 or 2 wrong tries, open, locked. Events: right code, wrong code, door shuts, five minutes pass.

Easily forgotten:

- Two wrong codes, a right code, then two wrong codes again. The counter must start from zero, so the door must not lock.
- The right code while the keypad is locked. It must be refused.
- The right code just before and just after five minutes, which is a boundary in time.
- A wrong code while locked. Does the time start again? The requirement does not say, so ask.

### Key points

- A state table shows the events that must be refused, and these are the tests that people forget.
- Error guessing uses a written list of things that often break.
- Exploratory testing means learning, designing and testing at once, with a mission and a time limit.
- Turn important findings into automated tests.

### Questions

Question: How would you test an order that can be new, paid, shipped or cancelled?
Answer: I would build a table with every state and every event. Then I test all allowed transitions and all forbidden ones, such as paying twice or cancelling after shipping. Finally I test some whole paths, because a bug may need a certain history.

Question: What is the difference between exploratory testing and clicking around without a plan?
Answer: Exploratory testing has a mission, a time limit and notes, and each observation decides the next test. At the end you can say what was covered and what was not. Random clicking leaves no information about coverage and is hard to repeat.

Question: If all tests are automated, is there still a need for testing by hand?
Answer: Yes. Automated tests check what somebody expected. A person notices things that nobody thought of, such as a confusing text, a wrong picture or a strange delay. I automate the repeated checks and use the time that this frees for exploration of new and risky parts.

## Kinds of tests, test cases and test plans
Testers use many names: smoke, sanity, regression, acceptance. In an interview you must explain them, and in a team everybody must mean the same thing. The names are easier when you see that they answer different questions.

### What part of the system?

| Level | What is tested | Usually by |
|---|---|---|
| Unit | one function or class | developers |
| Integration | parts together, such as code and database | developers, testers |
| System | the whole product in an environment like production | testers |
| Acceptance | whether it does what the customer needs | users, product owner |

### What quality?

**Functional** tests check what the system does: the discount is right, the mail is sent. **Nonfunctional** tests check how well: speed under load (**performance**), behavior far beyond the normal load (**stress**), protection against attacks (**security**), whether people can understand it (**usability**) and whether people with disabilities can use it (**accessibility**).

### Why now?

- **Smoke test**: a few quick checks of the most important functions after a new build. If they fail, the build goes back and nobody spends a day on it.
- **Sanity test**: a short look at one area after a small change, to see whether deeper testing makes sense. Many teams do not separate it from a smoke test.
- **Regression test**: old tests run again, to see that a change did not break something else.
- **Retest**, also called confirmation test: the exact steps of a fixed bug again, to see that it is gone.

Retest and regression are often confused. The first asks "is this bug fixed?", the second "did the fix break something else?".

### How much do you see inside?

In **black box** testing you know only the outside: inputs, outputs, requirements. Classes, boundaries and decision tables are black box techniques. In **white box** testing you use the code, for example to run both sides of every `if`. **Gray box** is between them: you test from outside, but you know the database and the design.

**Verification** asks whether you build the product as it was specified. **Validation** asks whether it is the product that people need. A program can pass the first and fail the second.

### A written test case

A test case that another person can run needs these parts:

| Part | Example |
|---|---|
| ID and title | CHK-12: voucher is refused after its last day |
| Precondition | voucher SPRING with last day yesterday, cart with one item of 40 |
| Steps | 1. Open the cart. 2. Enter SPRING. 3. Press Apply |
| Expected result | message "This voucher has expired", total is still 40 |
| Actual result and status | filled in when it is run |

The expected result must be exact. "The system behaves correctly" is not a test, because everybody understands something different. One case checks one thing, and it does not depend on the case before it.

A **checklist** is shorter: "voucher expired", "voucher used twice". It is enough when the testers know the product. Detailed steps are useful for new people, for audits and for rare tasks. They also cost time with every change of the product, so do not write them by habit.

A **traceability matrix** is a table that links each requirement to its test cases. It answers two questions quickly: which requirement has no test, and which tests must run when a requirement changes.

### A test plan

A plan for a release says, on one or two pages: what is tested and what is not, the risks, the kinds of test, the environment and data, who does what and when, and the **entry and exit criteria**. Entry: what must be true before you begin, for example "the build passes the smoke test". Exit: when you may stop, for example "all critical cases passed and no open bug of high severity". The section "not tested" is the most valuable one, because it makes the remaining risk visible to those who decide.

### Exercise

A fix changes the calculation of the tax. Which tests do you run, in which order, and what is each of them called?

### Solution

1. Smoke test on the new build: does it start, can one order be placed?
2. Retest: the steps of the reported tax bug, now with the right result.
3. New cases near the fix: the boundaries of the tax rule and other rates.
4. Regression: everything that uses the tax, such as invoice, refund, reports and export.

The order goes from cheap and decisive to broad. There is no point in a long regression run if the build does not start or the bug is still there.

### Key points

- Unit, integration, system and acceptance describe the size of what is tested.
- A smoke test is broad and shallow, and it decides whether testing begins at all.
- A retest checks the fixed bug, and a regression test checks everything else.
- A test case needs a precondition, steps and an exact expected result.
- A plan should say what is not tested.

### Questions

Question: What is the difference between smoke testing and regression testing?
Answer: A smoke test is a small set of quick checks after a build that shows whether the main functions work at all. Regression testing is broad: existing tests run again to find old functions that a change broke. The first decides whether to begin, the second whether to release.

Question: What is the difference between verification and validation?
Answer: Verification checks that the product matches its specification, for example through reviews and tests against the requirements. Validation checks that the product solves the user's real problem, for example in an acceptance test. A product can match a wrong specification perfectly.

Question: What does a good manual test case contain?
Answer: A clear title, the precondition with its data, numbered steps and an exact expected result, plus a place for the actual result. It checks one thing and does not depend on other cases. Another person should be able to run it and reach the same verdict.

Question: When do you stop testing?
Answer: Never because everything is proven, since that is impossible. I stop when the exit criteria agreed in the plan are met: the important risks and cases are covered, no serious bugs are open, and new tests find little. If time runs out before that, I report which risks remain, so that the owner can decide.

## Bug reports that get fixed
Finding a bug is half of the work. If the developer cannot repeat it, the report comes back with "works for me", and both of you have lost an hour. A good report lets another person see the problem on the first attempt.

### What belongs in a report

| Part | Good example |
|---|---|
| Title | Voucher is applied twice when Apply is pressed quickly two times |
| Environment | version 4.12.0, staging, Firefox on Windows, user role "customer" |
| Precondition | cart with one item of 40, voucher of 10 percent |
| Steps | 1. Enter the voucher. 2. Press Apply twice within one second |
| Expected | total 36 |
| Actual | total 32.40 |
| How often | 5 of 5 tries |
| Evidence | screenshot, request ID, log line, time |

The title names the place, the problem and the condition. "Voucher does not work" would fit twenty different bugs, and nobody will find it again when they search.

Describe what you **saw** and mark what you only suspect. "The total is 32.40" is a fact. "The discount is calculated in the wrong service" is a guess, and it may send the developer to the wrong place.

### Before you press Send

1. **Repeat it.** Does it happen every time? If not, write how often, and what you noticed.
2. **Make it smaller.** Try it without the voucher, with another browser, with one item. Remove every step that is not needed. Three steps are better than twelve.
3. **Find the limits.** Does it happen for other users, other amounts, the last version? "New in 4.12.0, 4.11.3 is fine" saves hours, because the cause is among the changes between them.
4. **Search for duplicates.** If the bug is known, add your new facts there.

Write one bug in each report. If two are together, one is fixed, the report is closed and the other is forgotten. Remove passwords and personal data from logs and screenshots.

### Severity and priority

**Severity** says how much damage the bug does. **Priority** says how soon it should be fixed. The tester usually proposes the first, and the product owner decides the second, because it depends on the business.

| Severity | High priority | Low priority |
|---|---|---|
| high | nobody can pay | crash in a report that one person runs once a year |
| low | wrong company name on the start page before a launch | a line is one pixel too long on an old screen |

Interviewers love the two mixed cells, so keep one example of each in mind.

### The life of a bug

```text
new -> assigned -> in progress -> fixed -> retest -> closed
 |                                           |
 +-> rejected, duplicate, later              +-> reopened
```

Tools use different names, but the idea is the same. "Fixed" is the word of the developer. "Closed" comes after somebody checked it in the version that will be released. If the bug is still there, reopen the report with the new version number and what you saw.

When a developer rejects a report as "not a bug", first look at the requirement together. If the text is unclear, the product owner decides. Stay with the effect on the user and not with the question of who is right. Sometimes the behavior is correct and the requirement is bad, and this is a useful result as well.

### Exercise

Improve this report: "Search is broken!!! It shows nothing. Please fix quickly."

### Solution

```text
Title: Search finds nothing when the term ends with a space
Version: 4.12.0 on staging, Chrome and Firefox, any user
Steps:
  1. Open the product list.
  2. Type "lamp " with a space at the end and press Enter.
Expected: the same 14 products as for "lamp"
Actual: "No results", with status 200 from the server
Frequency: always. It does not happen in 4.11.3
Note: copied text often ends with a space, so users will meet this
```

The condition is in the title, two steps are enough, and the version limits the search for the cause. The note explains why it matters without demanding anything.

### Key points

- Title, environment, steps, expected and actual result let another person see the bug at once.
- Repeat it, make it smaller and find its limits before you report it.
- Severity is the damage, and priority is the order of the work.
- Only a retest in the right version closes a bug.

### Questions

Question: What is the difference between severity and priority? Give an example where they differ.
Answer: Severity is the damage that the bug causes, and priority is how soon it must be fixed. A wrong company name on the start page does little damage but must be corrected before a launch, so its severity is low and its priority high. A crash in a function that nearly nobody uses can be the opposite.

Question: A developer closes your bug with the comment "cannot reproduce". What do you do?
Answer: I repeat it with a clean environment and compare versions, data, browser, role and settings, since one of them probably differs. Then I add exact steps, a recording, the time and the request ID, or show it on my screen. If I cannot repeat it either, I say how often it happened and keep the evidence.

Question: What do you do with a bug that appears only sometimes?
Answer: I report it anyway, with the frequency, such as 3 of 20 tries, the time and the logs. I look for what differs between good and bad runs: speed, data, parallel users, the first call after a start. A bug that comes and goes is often a timing problem, and it can be serious.

Question: Who decides whether a bug is fixed before the release?
Answer: The product owner or whoever is responsible for the release, because it is a business decision. The tester supplies the facts: how bad it is, how often it happens, who is affected and whether there is a workaround.
