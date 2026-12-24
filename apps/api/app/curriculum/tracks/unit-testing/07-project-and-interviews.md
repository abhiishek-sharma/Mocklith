---
title: A tested feature and interview preparation
level: advanced
---

## Project: a booking feature from rule to release
In this lesson you build a small feature the way a careful team does it, and use most of what you have learned. A library lends meeting rooms. A room can be booked for whole hours from 8 to 20, for at most 4 hours, and two bookings of one room may not overlap.

### 1. Questions and cases before code

Write the cases first. The length has the boundaries 1 and 4, so test 0, 1, 4 and 5 hours. The day has the boundaries 8 and 20. For overlap, think about all positions of two time ranges:

| New booking against 10 to 12 | Allowed? |
|---|---|
| 8 to 10, ends when the other begins | yes |
| 12 to 13, begins when the other ends | yes |
| 9 to 11, overlaps the start | no |
| 11 to 13, overlaps the end | no |
| 9 to 13, contains it | no |
| 10 to 12, identical | no |

The first two rows are a question to the library: is there a break between two bookings? The answer is no. Now it is written down.

### 2. The rule as a pure function

```python
def problem_with(start, end, taken):
    if not 1 <= end - start <= 4:
        return "length"
    if start < 8 or end > 20:
        return "opening hours"
    if any(start < last and first < end for first, last in taken):
        return "overlap"
    return None


taken = [(10, 12)]
cases = [
    (8, 10, None), (12, 13, None), (16, 20, None),
    (9, 11, "overlap"), (11, 13, "overlap"),
    (9, 13, "overlap"), (10, 12, "overlap"),
    (13, 13, "length"), (13, 18, "length"), (13, 12, "length"),
    (7, 9, "opening hours"), (18, 21, "opening hours"),
]
for start, end, expected in cases:
    assert problem_with(start, end, taken) == expected, (start, end)
print(len(cases), "cases passed")
```

Output:
```text
12 cases passed
```

Two ranges overlap when each one starts before the other ends. With `<=` instead of `<`, the first two cases would fail, so the boundary is protected. The function knows nothing about a database, and all twelve cases run in less than a millisecond.

### 3. The store and the service

The service loads the bookings, asks the rule and saves. The store is passed in.

```python
import sqlite3


class Bookings:
    def __init__(self, db):
        self.db = db
        db.execute(
            "CREATE TABLE IF NOT EXISTS booking (room TEXT, day TEXT,"
            " start INTEGER, end INTEGER, UNIQUE (room, day, start))"
        )

    def of(self, room, day):
        sql = (
            "SELECT start, end FROM booking"
            " WHERE room = ? AND day = ? ORDER BY start"
        )
        return self.db.execute(sql, (room, day)).fetchall()

    def add(self, room, day, start, end):
        row = (room, day, start, end)
        self.db.execute("INSERT INTO booking VALUES (?, ?, ?, ?)", row)


store = Bookings(sqlite3.connect(":memory:"))
store.add("blue", "2031-05-02", 14, 15)
store.add("blue", "2031-05-02", 9, 10)
store.add("blue", "2031-05-03", 11, 12)
store.add("red", "2031-05-02", 11, 12)
assert store.of("blue", "2031-05-02") == [(9, 10), (14, 15)]
assert store.of("green", "2031-05-02") == []
print("store passed")
```

Output:
```text
store passed
```

This is an integration test with real SQL. The rows for another day and another room must not appear, and the rows were inserted in the wrong order on purpose. Without these three details, three different mistakes in the query would stay hidden.

### 4. One test of the way through everything

```python
def book(store, room, day, start, end, check):
    problem = check(start, end, store.of(room, day))
    if problem:
        return 409 if problem == "overlap" else 422, problem
    store.add(room, day, start, end)
    return 201, "booked"


class MemoryStore:
    def __init__(self):
        self.rows = []

    def of(self, room, day):
        return [row[2:] for row in self.rows if row[:2] == (room, day)]

    def add(self, *row):
        self.rows.append(row)


store = MemoryStore()
check = lambda start, end, taken: "overlap" if (start, end) in taken else None
print(book(store, "blue", "2031-05-02", 9, 10, check))
print(book(store, "blue", "2031-05-02", 9, 10, check))
print(len(store.rows), "row saved")
```

Output:
```text
(201, 'booked')
(409, 'overlap')
1 row saved
```

This test does not repeat the twelve cases. It checks what belongs to the service: the right status, and that nothing is saved after a refusal. In the real project you would connect the real rule and run the same flow once more through the HTTP client of your framework.

### 5. What could still go wrong?

Two people press the button in the same second. Both requests read the bookings before one of them has saved, both find the room free, and both save. No test above notices this, because all of them run one after the other. The unique key stops only two bookings with the same start. A real solution is a rule in the database or a lock on the room, plus a test that starts two requests at the same time and expects exactly one success. Name such a gap in the review, even when you do not close it at once.

### Key points

- Collect cases and open questions before you write code.
- Put the rule into a pure function and test all cases there.
- Test the store with a real database, including rows that must not appear.
- Test the service for what only the service does, and do not repeat the rule.
- Say openly what your tests do not cover, such as two requests at the same time.

### Questions

Question: How do you test whether two time ranges overlap?
Answer: I list all positions: before, touching at the end, overlapping the start, inside, containing, identical, overlapping the end, touching at the start, after. The touching cases are the boundary, and the requirement must say whether they are allowed. The condition is that each range starts before the other ends.

Question: Why do the tests of the service not repeat all cases of the rule?
Answer: The rule is tested completely as a pure function, where each case costs one line. The service tests check what the service adds: it asks the rule, maps the problem to a status and saves nothing after a refusal. Repeating the cases would only make the suite slower and harder to change.

Question: All tests are green, but in production two people sometimes get the same room. What is missing?
Answer: A test with two requests at the same time. Checking and saving are two steps, so both requests can see a free room. The fix belongs in the database, as a constraint or a lock, and the test should start parallel requests and expect exactly one success.

## Interview questions for developers
Interviewers ask developers about tests for two reasons. They want to see whether you can write them, and they want to hear how you decide. For the second, short and certain answers with an example from your own work are best. This lesson collects the questions with the most weight and shows what a good answer contains.

### What they listen for

- You speak about **risk and behavior**, not about numbers of tests.
- You know the **cost** of tests as well as their use.
- You can say what you would **not** test.
- You can tell a story: a bug, the test that would have found it, and what you changed.

Prepare two such stories. One about a test that saved you, and one about a suite that was a burden and what you did about it.

### Small code, many questions

A favorite task is to show a short function and ask for tests. Say the cases aloud before you write.

```python
def percent_off(price, percent):
    if percent < 0 or percent > 100:
        raise ValueError("percent must be between 0 and 100")
    return price - price * percent // 100


for case in ((200, 0), (200, 100), (200, 25), (99, 50), (0, 50)):
    print(case, percent_off(*case))
```

Output:
```text
(200, 0) 200
(200, 100) 0
(200, 25) 150
(99, 50) 50
(0, 50) 0
```

A strong candidate lists: an ordinary value, the boundaries 0 and 100, the refused values -1 and 101, and the rounding with 99. Then come questions: is 50 the right result for half of 99, or 49? Can the price be negative? Are these cents? Asking about the rounding impresses more than ten further values, because it shows that you look for what the requirement forgot.

### If you must write the tests live

Begin with the simplest case and get it running, because a running test with one case is worth more than ten in your head. Then add the boundaries, one after the other, and say why each one is there. When a test fails, read the message aloud and explain it before you change anything. Leave the design of helpers for the end. If time runs out, list the cases that you would still add.

### Tricky points

| Statement | Better |
|---|---|
| "Mocks make tests isolated, so mock everything" | mock the borders, use real objects inside |
| "Private methods need tests" | test them through the public behavior |
| "100 percent coverage means that it is tested" | it means executed, not checked |
| "Unit tests are enough" | faults between parts need integration tests |
| "TDD is always better" | it fits clear rules, less so for exploring |
| "A unit is a class" | a unit is a piece of behavior, whatever its size |

Two schools exist on the last point. One replaces all neighbors of a class with doubles (often called the London or mockist school). The other uses the real neighbors as long as they are fast (the Detroit or classic school). Know both, and say which one you prefer and why. A good reason for the second is that its tests survive refactoring. A good reason for the first is that a failure points at one class.

### Exercise

You are asked: "Write tests for a function that returns the longest word in a sentence." List your cases and questions before you write any code.

### Solution

Cases: an ordinary sentence, one word, an empty text, only spaces, two words of equal length, several spaces between words, a sentence with punctuation such as `"Hello, world!"`.

Questions: which word wins when two are equally long? Does the comma belong to the word? What should happen with an empty text: an empty result or an error? Is a word with a hyphen one word or two?

State your assumption for each question, for example "the first one wins", and then write the test for it. The test then documents the decision.

### Key points

- Speak about risk, behavior and cost, and give an example from your work.
- Say cases and open questions aloud before you write code.
- Know the common half truths about mocks, coverage and private methods.
- Know both schools of unit testing and have a reasoned preference.

### Questions

Question: What makes a unit test good?
Answer: It checks one behavior through the public interface, fails only when this behavior is broken, and says in its name and message what is wrong. It is fast, independent and repeatable. And it would catch a mistake that somebody could really make.

Question: You join a project with 2 percent coverage. What do you do in your first weeks?
Answer: I do not stop everything to write tests. I make the test command and the build work, agree that new code and every fixed bug get a test, and add characterization tests where I must change something. Then I protect the most important journeys with a few end to end tests. Coverage then grows where the work happens.

Question: How do you test code that runs in parallel?
Answer: First I separate the logic from the threads, so that most of it can be tested in a simple way. For the parallel part I run many threads that begin together at a barrier, check what must stay true, such as that no update is lost, and repeat it often. I also use a race detector if the language has one, because a passing test does not prove that there is no race.

Question: How do you decide between a mock and the real object?
Answer: If the real object is fast, always gives the same result and has no effect outside, I use it. If it is slow, random, costs money or is hard to bring into an error state, I use a double at that border. For the most important borders I also keep a test against the real thing.

Question: Tell me about a time when tests were a problem.
Answer: A good answer names a real situation, for example a suite in which each refactoring broke fifty tests because they checked calls between classes. Then it says what you did: you rewrote the tests to check results, removed duplicates, and agreed on rules in the team. It ends with the effect, such as a faster build or fewer false alarms.

## Interview questions for testers
Interviews for testing jobs usually have three parts: terms, a practical task such as "how would you test this login page", and questions about cooperation. The terms were explained in the chapter on test case design. Here the focus is on the practical part, where most candidates lose points because they start to list random inputs.

### A structure for "how would you test X?"

1. **Ask.** Who uses it, what is the most important purpose, what already exists, what are the rules, which devices?
2. **State the risks.** What would be the worst failure?
3. **Go through areas**, not single inputs: function, boundaries, states, errors, permissions, performance, usability, accessibility, compatibility.
4. **Set priorities.** What would you test first if you had one hour?
5. **Say what you would automate**, at which level, and what you would explore by hand.

### Example: a login page

The purpose is to let the right people in and keep the others out. The worst failures are that nobody can sign in, and that a stranger can.

| Area | Ideas |
|---|---|
| Function | right data, wrong password, unknown user, empty fields, sign out |
| Text handling | spaces around the email, capital letters, very long input, accents in the password |
| States | locked after several wrong tries, unconfirmed email, expired password, already signed in |
| Security | the same message for "unknown user" and "wrong password", limited attempts, no password in the address or logs, quotes in the input |
| Session | back button after signing out, second tab, timeout, "remember me" |
| Usability | works with the keyboard only, field labels for screen readers, password manager fills it |
| Compatibility | main browsers, small screens, slow network |

With one hour: right data, wrong password, the lock, access to a protected page without login, and signing out followed by the back button. Automate the function tests through the API, one journey through the browser, and explore the rest by hand.

Say why the same message matters: if the page says "this email is unknown", an attacker can find out who has an account. One such explanation is worth more than ten further inputs.

### The famous odd tasks

"How would you test a pen, a lift, a coffee machine?" They do not want to know anything about pens. They want to see the structure from above. For a lift: who uses it (people, goods, somebody in a wheelchair)? Risks: the door closes on a person, the cabin falls, somebody is trapped. Boundaries: the maximum weight and slightly more, the lowest and the highest floor. States: a button pressed twice, a call while moving in the other direction, two calls at once, power failure, alarm. Stop after two or three minutes and offer to go deeper into one area.

### Cooperation

Typical questions: a developer says that your bug is a feature. The release is tomorrow and you have just found something bad. Testing time was cut in half. In all three, show the same attitude: facts first, the effect on users, options with their risks, and a decision by the person who is responsible for it. You do not block a release alone, and you do not hide a risk.

### Exercise

"How would you test the search field of an online shop?" Answer with the five steps, in at most ten sentences.

### Solution

I would first ask how customers search, how large the catalog is, and whether the search corrects typing errors. The worst failures are that a product that exists is not found and that the search is so slow that people leave. Function: exact name, part of a name, several words, no result, a typing error, filters together with sorting. Boundaries: one character, a very long text, only spaces, special characters, exactly one full page of results and one more. States: new and deleted products appear and disappear, the back button keeps the results. Quality: the time with a full catalog and many users, labels for screen readers, small screens. In one hour I would check the twenty most frequent search terms, no result, special characters and the paging. I would automate the search rules through the API with a small fixed catalog, and one search through the browser. By hand I would explore whether the order of the results makes sense, because that needs judgment.

### Key points

- Answer with a structure: ask, risks, areas, priorities, automation.
- Name the reason behind a test, above all for security and permissions.
- Odd objects such as a lift test your structure, not your knowledge of lifts.
- In conflicts, bring facts and options, and leave the decision to the responsible person.

### Questions

Question: The release is tomorrow, and you find a serious bug. What do you do?
Answer: I repeat it, find out who is affected and whether there is a workaround, and tell the responsible person at once with these facts. Then I offer options with their risks: fix and retest, switch the function off, release with a known problem or postpone. The decision is not mine alone, but it must be made with the full information.

Question: Your time for testing is cut in half. How do you react?
Answer: I order the remaining work by risk, test the most important journeys and the changed areas first, and drop what matters least. Then I write down what will not be tested and which risk this means, so that the decision is taken openly. I also ask whether some checks can be automated for the next time.

Question: Which test cases would you automate, and which not?
Answer: I automate checks that are repeated often, have a clear expected result and protect important functions, at the lowest level that can catch the fault. I do not automate things that change every week, are run once, or need human judgment, such as whether a page looks confusing.

Question: How do you test when there is no written requirement?
Answer: I ask the people who know: product owner, support, users. I also use similar products, the old version and common expectations as a reference, and I explore. I write down the behavior that I assume and have it confirmed, so that a requirement comes out of my work.

Question: How do you measure whether testing in your team is good?
Answer: By the problems that reach customers and what they cost, how fast the team gets reliable feedback, and how often builds fail without a reason. I would not count test cases or bugs per person, because these numbers grow without any gain in quality.

## Longer scenarios with full answers
In the last part of many interviews you get a situation without a single right answer. The interviewer wants to follow your thinking. Take half a minute, repeat the problem in one sentence, ask one or two questions, and then go step by step. Here are three such scenarios with the way to an answer.

### Scenario 1: money moved twice

"Our service transfers money between two accounts. Last week a customer was charged twice. How would you have tested this?"

Start with the cause that is most likely: the first request timed out, the client sent it again, and the server treated it as a new one. Then state what must always be true: for one request key, there is at most one transfer, and the sum of all accounts never changes.

```python
class Bank:
    def __init__(self, **accounts):
        self.accounts = accounts
        self.done = {}

    def transfer(self, key, source, target, amount):
        if key in self.done:
            return self.done[key]
        if amount <= 0 or self.accounts[source] < amount:
            return "refused"
        self.accounts[source] -= amount
        self.accounts[target] += amount
        self.done[key] = "ok"
        return "ok"


bank = Bank(ana=100, bo=0)
print(bank.transfer("k1", "ana", "bo", 60), bank.transfer("k1", "ana", "bo", 60))
print(bank.transfer("k2", "ana", "bo", 60), bank.accounts)
```

Output:
```text
ok ok
refused {'ana': 40, 'bo': 60}
```

The tests: the same key twice moves the money once. A new key counts as a new transfer. The limits are the exact balance, one more than the balance, zero and a negative amount. At the integration level, with the real database: a failure between the two changes leaves both accounts as they were, and two requests with the same key at the same time create one transfer. At the end mention monitoring: a nightly check that all balances fit the list of transfers.

### Scenario 2: a million lines without tests

"You are the new lead of an old system. Each release breaks something. Where do you begin?"

Do not promise full coverage. A good plan has an order:

1. **Look at the facts**: which bugs of the last six months hurt most, and in which modules? Usually a few files cause most of them.
2. **A net at the top**: five to ten tests of the most important journeys, run before each release. They are coarse but quick to get.
3. **A rule for new work**: each change in these modules begins with characterization tests, and each bug gets a test.
4. **Smaller releases** with an easy way back, because small changes break less and are easier to understand.
5. **Show the progress** with numbers that matter: failed releases, bugs found by customers.

### Scenario 3: the suite that nobody trusts

"We have 3000 tests, 40 minutes, and about 15 fail at random. The developers ignore red. What do you do?"

First restore the meaning of red. Move the random ones into quarantine on the first day, with a list of names and a date, so that the main build is green and a red one is real again. Then look for groups: perhaps ten of the fifteen share one cause, such as one account or a fixed pause. Repair causes, not tests. In parallel, measure the time. Often a tenth of the tests uses half of the time, and some repeat what others check. Agree in the team: a flaky test is repaired or deleted within a week. Do not begin with a new tool. The problem moves along with the tests.

### How such answers are judged

- Did you ask before you answered?
- Did you set priorities, or list everything you know?
- Did you say what you would **not** do?
- Did you mention how you would notice that it worked?

### Exercise

"An airline shows a wrong price for some flights, about one in a thousand searches. Users complain, and all tests are green. What do you do?" Write down your first five steps.

### Solution

1. Collect real cases with the time, the search and the shown and correct price, and look for what they share: currency, date, route, or a change of price shortly before.
2. State a guess that can be tested, for example "old prices come from a cache after a change". Repeat it on a test system: change a price and search at once.
3. Write a failing test at the lowest level that shows the fault, such as a cache test with a controlled clock.
4. Fix it, and add a check in production that compares a sample of shown prices with the source and raises an alarm.
5. Ask why the tests were green. Probably every test began with an empty cache. Add the missing kind of case, "data changes while a copy exists", for other places as well.

### Key points

- Repeat the problem, ask, then go step by step.
- Name what must always be true, and derive the tests from it.
- Repair trust in a suite first, then its speed and its size.
- End with how you would notice that your plan works.

### Questions

Question: How do you test that a repeated request does not create a second payment?
Answer: The client sends a unique key with each payment. I test that the same key twice returns the same result and moves the money once, that a new key counts as a new payment, and that two parallel requests with the same key create one payment. The parallel case needs the real database, because the guarantee comes from a unique constraint there.

Question: Fifteen of 3000 tests fail at random, and everybody ignores the build. What is your first step?
Answer: I take the unstable tests out of the blocking build and put them on a list with an owner and a date, so that a red build means something again. Then I look for common causes and repair those. Without trust in the result, more tests or more speed are useless.

Question: All tests are green, but users report wrong results. What does this tell you?
Answer: The tests lack a kind of situation that exists in reality, such as old data, parallel use, unusual input or a wrong assumption about a neighbor. I collect real cases, repeat the fault, add a failing test and then ask which similar situations are missing elsewhere.

Question: You have one day to test a feature that took a month to build. How do you use it?
Answer: I spend the first half hour with the developers to learn the risks and what is already tested automatically. Then I test the main journeys, the changed neighbors and the worst possible failures, and explore the rest in timed sessions. At the end of the day I report what I covered, what I found and what remains unknown.
