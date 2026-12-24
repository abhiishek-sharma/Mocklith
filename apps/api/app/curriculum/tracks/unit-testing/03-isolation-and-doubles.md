---
title: Isolation and test doubles
level: intermediate
---

## Independent and repeatable tests
A test fails in the full run and passes when you run it alone. Another one fails only on the last day of the month. Such tests waste days, and after a while people stop believing the red color at all. Nearly always the reason is the same: the test depends on something that it does not control.

### Five properties of a good unit test

- **Fast**: milliseconds, so that nobody hesitates to run it.
- **Independent**: it passes alone, in any order, and next to any other test.
- **Repeatable**: the same result today and tomorrow, on a laptop and on the server.
- **Self checking**: it decides by itself between passed and failed.
- **Timely**: it is written together with the code, not months later.

The first letters form the word FIRST, which people like to ask for in interviews.

### Shared state

Two tests are linked when one changes something that the other reads: a global variable, a file, a row in a database, a class attribute, an environment variable, a cache.

```python
settings = {"currency": "EUR"}


def format_price(cents):
    return f"{cents / 100:.2f} {settings['currency']}"


def test_dollar():
    settings["currency"] = "USD"
    assert format_price(500) == "5.00 USD"


def test_default():
    assert format_price(500) == "5.00 EUR"


def run(*tests):
    settings["currency"] = "EUR"
    for test in tests:
        try:
            test()
            print(test.__name__, "passed")
        except AssertionError:
            print(test.__name__, "FAILED")


run(test_default, test_dollar)
print("other order:")
run(test_dollar, test_default)
```

Output:
```text
test_default passed
test_dollar passed
other order:
test_dollar passed
test_default FAILED
```

`test_dollar` is the guilty one, but `test_default` turns red. That is what makes such failures slow to find. The best cure is to have no shared object: create the settings in each test and pass them to the code. If a global object cannot be avoided, change it through a tool that puts the old value back after the test, even when the test fails.

Run your tests in **random order** from time to time, or always. Hidden links then show up on the day somebody creates them, and not a year later. Good tools print the seed of the order, so that you can repeat it.

### Time

Code that asks for the current time gives a different answer on every run. Pass the time in:

```python
from datetime import date


def is_overdue(due, today):
    return today > due


assert not is_overdue(date(2031, 5, 1), today=date(2031, 5, 1))
assert is_overdue(date(2031, 5, 1), today=date(2031, 5, 2))
print("both sides of the limit are tested")
```

Output:
```text
both sides of the limit are tested
```

With a fixed day you can test exactly the boundary, which you could never do with the real clock. Also beware of the **time zone** of the machine. A test that passes in one country and fails on a build server that runs in UTC usually mixes local time and UTC.

### Random values

Pass in the random generator, and use one with a fixed seed in the test. Or check what must be true for every result, for example that a shuffled list still has the same items.

```python
import random


def pick_winner(names, rng):
    return rng.choice(names)


names = ["Ana", "Bo", "Cy"]
first = pick_winner(names, random.Random(7))
second = pick_winner(names, random.Random(7))
print(first == second, first in names)
```

Output:
```text
True True
```

The same seed gives the same choice. Do not write a test that says "seed 7 gives Bo" if you can avoid it, because a new version of the library may choose another name.

### Other hidden inputs

- **The network and the file system**: use a stand-in, or a temporary folder that belongs to the test.
- **The order of a set, a directory listing or a query without ORDER BY**: sort before you compare.
- **Language and region of the machine**: number and date formats differ.
- **Speed**: never wait with a fixed pause. Wait for the event itself, with a time limit.

### Exercise

A test creates the file `/tmp/report.csv`, checks its content and leaves it there. Name two situations in which this goes wrong, and repair it in words.

### Solution

If two runs happen at the same time, for example two builds on one server, they overwrite the file of each other. And if the code stops writing the file, the test still finds the one from the last run and passes. Create a new temporary folder for each test and pass its path to the code. The folder is empty at the start, so an old file cannot help, and it is removed at the end.

### Key points

- A test must pass alone, in any order and many times.
- Shared state makes an innocent test fail, so create fresh data for each test.
- Pass in the clock and the random generator instead of reaching for them.
- Random order reveals hidden links between tests early.

### Questions

Question: A test fails in the full run but passes when you run it alone. What do you suspect?
Answer: Another test leaves shared state behind, such as a changed global, a file, a cache or a database row. I look for the test that runs before it, for example by running halves of the suite, and then give each test fresh data or a proper cleanup. Random order helps to find other cases.

Question: How do you test a function that depends on the current date?
Answer: I change it so that the date or a clock comes in as a parameter. The test then supplies a fixed date and can check the exact limits, while production code supplies the real one. If the code cannot be changed, a library that freezes the clock is the second choice.

Question: What does FIRST mean for unit tests?
Answer: Fast, independent, repeatable, self checking and timely. A test with these properties can run after every change, gives the same answer everywhere and needs no human to judge the result.

Question: Why is it useful to run tests in random order?
Answer: Tests that depend on each other pass by luck in the usual order. Random order makes the hidden link fail soon after somebody creates it, when it is easy to find. The tool must print the seed, so that the same order can be repeated.

## Stubs, mocks, fakes and spies
Your function sends a mail, charges a card or asks another service for the weather. In a test you do not want a real mail, a real payment or real weather. You replace the real part with a stand-in. The general name for such a stand-in is **test double**.

### The kinds

People call everything a mock, but the exact words are useful, because the kinds solve different problems.

| Double | What it does | Use it when |
|---|---|---|
| Dummy | fills a parameter and is never used | the call needs an argument that does not matter |
| Stub | returns a fixed answer | the test needs a certain input from outside |
| Fake | really works, but in a simple way | many tests need a store or a queue |
| Spy | records its calls, so that you check them later | the effect is a call to the outside |
| Mock | knows in advance which calls to expect and fails if they differ | the same as a spy, in another style |

A stub deals with what comes **into** your code. A spy or a mock deals with what goes **out**.

### Written by hand

You do not need a library. Here is a function with one dependency in each direction:

```python
class StubWeather:
    def __init__(self, degrees):
        self.degrees = degrees

    def temperature(self, city):
        return self.degrees


class SpyMailer:
    def __init__(self):
        self.sent = []

    def send(self, to, text):
        self.sent.append((to, text))


def warn_about_frost(city, email, weather, mailer):
    if weather.temperature(city) < 0:
        mailer.send(email, f"Frost in {city}")


def test_frost_sends_one_mail():
    mailer = SpyMailer()
    warn_about_frost("Oslo", "a@example.com", StubWeather(-3), mailer)
    assert mailer.sent == [("a@example.com", "Frost in Oslo")]


def test_zero_degrees_sends_nothing():
    mailer = SpyMailer()
    warn_about_frost("Oslo", "a@example.com", StubWeather(0), mailer)
    assert mailer.sent == []


test_frost_sends_one_mail()
test_zero_degrees_sends_nothing()
print("passed")
```

Output:
```text
passed
```

With the stub you decide the temperature, so you can test the boundary at zero in the middle of summer. With the spy you see the effect without sending anything. Also notice the second test. That something does **not** happen is easily forgotten.

### Fakes

A fake has real behavior. The best known example is a store that keeps its data in a dictionary:

```python
class MemoryUsers:
    def __init__(self):
        self._by_email = {}

    def add(self, email, name):
        if email in self._by_email:
            raise ValueError("email is taken")
        self._by_email[email] = name

    def find(self, email):
        return self._by_email.get(email)


users = MemoryUsers()
users.add("sam@example.com", "Sam")
print(users.find("sam@example.com"), users.find("nobody@example.com"))
```

Output:
```text
Sam None
```

Tests with a fake read naturally: add a user, call the code, look at the store. They do not mention which methods were called, so they survive a rewrite of the code. The price is that a fake is code which can be wrong. Run the **same** tests against the fake and against the real store, at least in the nightly build. Then you know that both behave alike, for example that both refuse a second user with the same email.

### State or interaction

There are two ways to check a result. **State**: after the call, look at the result or at the store. **Interaction**: check that a certain call was made. Prefer state. "The user can be found" stays true when you change how it is saved. "`save` was called once with these four arguments" breaks with each internal change. Check an interaction only when the call itself is the result, as with a mail, a payment or a message to a queue.

### What to replace

Replace things at the **border** of your system: network, clock, mail, payment, another team's service. Do not replace your own small classes and value objects. A price calculator can simply run. If you replace it as well, the test says only that your code calls your code. The danger of every double is that it returns what you **believe** the real part returns. If this belief is wrong, the tests are green and production fails. So keep a few tests against the real thing.

### Exercise

`checkout(cart, payments, receipts)` charges the total with `payments.charge(amount)`, which returns True or False. Only after a successful charge does it call `receipts.send(amount)`. Which doubles do you need, and which tests do you write?

### Solution

`payments` needs a double that returns a fixed answer and records the amount, so it is a stub and a spy in one. `receipts` needs a spy.

- The charge succeeds: the recorded amount equals the total, and one receipt was sent.
- The charge is refused: no receipt was sent, and the function reports the failure.
- The cart is empty: nothing was charged. The requirement should say what the function returns.

The cart needs no double. It is your own simple object.

### Key points

- A stub controls what comes in, and a spy or mock records what goes out.
- A fake is a simple working version, and it should pass the same tests as the real one.
- Prefer checking the state, and check calls only when the call is the effect.
- Replace the borders of the system, not every class.

### Questions

Question: What is the difference between a stub and a mock?
Answer: A stub returns prepared answers, so that the code under test gets the input that the test needs. A mock or spy is used to check the outgoing calls, for example that one mail was sent to the right address. With a stub you check the result of your code, with a mock you check its call.

Question: What is the risk of replacing every dependency with a mock?
Answer: The tests then check only that the code calls the mocks as it was written, and the mocks return what I assumed. They break when I refactor, and they can still pass when the real parts do not work together. I mock the borders of the system and use real objects inside.

Question: When is a fake better than a stub?
Answer: When many tests need several calls that belong together, such as saving and then finding a user. A fake keeps the data and behaves like the real store, so tests read naturally and do not list each call. I would verify the fake by running the same tests against the real store.

Question: How do you test that a function does not send a mail in a certain case?
Answer: I pass in a spy instead of the real mailer, run the function with that case and check that the list of sent mails is empty. I also have a test in which a mail is sent, because otherwise the empty list could come from code that never sends anything.

## Mocking libraries and their traps
Writing doubles by hand is clear, but it is work when an object has twenty methods. Libraries create them for you: `unittest.mock` in Python, Mockito in Java, `jest.fn` and `vi.fn` in JavaScript, Moq and NSubstitute in C#. They save time, and each of them makes a few mistakes very easy.

### A mock object

```python
from unittest.mock import Mock

mailer = Mock()
mailer.send.return_value = "queued"

print(mailer.send("sam@example.com", subject="Welcome"))
mailer.send.assert_called_once_with("sam@example.com", subject="Welcome")
print(mailer.send.call_count)
```

Output:
```text
queued
1
```

A `Mock` accepts any method name and any arguments, returns what you set, and records all calls. `side_effect` does more: give it an exception and the call raises it. Give it a list and each call returns the next item.

```python
from unittest.mock import Mock


def fetch_with_retry(client, tries=3):
    for attempt in range(1, tries + 1):
        try:
            return client.get()
        except TimeoutError:
            if attempt == tries:
                raise


client = Mock()
client.get.side_effect = [TimeoutError(), TimeoutError(), "data"]
print(fetch_with_retry(client), client.get.call_count)
```

Output:
```text
data 3
```

A network that fails exactly twice is nearly impossible to arrange for real. Here it takes one line. Testing failures is where mocks are most useful.

### Trap 1: a mock accepts everything

```python
from unittest.mock import Mock, create_autospec


class Mailer:
    def send(self, to, subject):
        ...


loose = Mock()
loose.sned("sam@example.com")
print("the typing error was accepted")

strict = create_autospec(Mailer, instance=True)
for call in (
    lambda: strict.sned("sam@example.com"),
    lambda: strict.send("sam@example.com"),
):
    try:
        call()
    except (AttributeError, TypeError) as error:
        print(type(error).__name__, "-", error)
```

Output:
```text
the typing error was accepted
AttributeError - Mock object has no attribute 'sned'
TypeError - missing a required argument: 'subject'
```

A plain mock agrees with anything, so the test stays green after somebody renames the real method or adds a parameter. `create_autospec` copies the names and the parameters of the real class. Use it as your default. In Java this problem is smaller, because Mockito builds mocks from real types and the compiler checks the calls.

### Trap 2: patching the wrong place

`patch` replaces a name for a short time and puts it back. It must replace the name that your code **looks up**, not the place where the thing was defined.

```python
import sys
import types
from unittest.mock import patch

mail = types.ModuleType("mail")
mail.send = lambda to: f"REAL mail to {to}"
sys.modules["mail"] = mail

shop = types.ModuleType("shop")
sys.modules["shop"] = shop
exec("from mail import send\ndef order(to):\n    return send(to)", shop.__dict__)

with patch("mail.send", return_value="fake"):
    print(shop.order("a@example.com"))
with patch("shop.send", return_value="fake"):
    print(shop.order("a@example.com"))
```

Output:
```text
REAL mail to a@example.com
fake
```

The first lines only create two small modules, `mail` and `shop`, inside one program. `shop` says `from mail import send`, and with that it has its own name `send`. Changing `mail.send` later does not touch it. So patch `shop.send`.

If you need five patches for one test, the design is asking for help. Pass the dependencies as arguments instead, as the next lesson shows.

### Trap 3: testing the mock

```python
from unittest.mock import Mock

prices = Mock()
prices.lookup.return_value = 7
assert prices.lookup("pen") == 7
print("this tests nothing of yours")
```

Output:
```text
this tests nothing of yours
```

Written like this it looks silly, but in long tests it happens often: everything that the check sees comes from a mock. Ask of each test: which line of my own code would make it fail?

### Trap 4: too much detail

`verify(repository).save(any())` in Mockito, or a check of the exact order of six calls, fixes the implementation in place. Each refactoring breaks the test, although users see no difference. Check only the calls that matter outside, and only the arguments that matter.

### Exercise

`Mock().send.asert_called_once()` contains a typing error. Without protection, what would happen to such a test, and how do you guard against this whole class of mistakes?

### Solution

A mock accepts every attribute, so a misspelled check could be just another recorded call that never fails. Python refuses names that start with `assert` or with some common misspellings of it, such as this one, but it cannot know every mistake. The guards are these: use `create_autospec`, compare recorded data yourself, as in `assert mailer.send.call_args_list == [...]`, and see each test fail once. A check that does nothing never fails.

### Key points

- `return_value` sets an answer, and `side_effect` raises errors or gives a series of answers.
- Create mocks from the real class, so that wrong names and arguments fail.
- Patch the name where the code looks it up, not where it is defined.
- Check only the calls that matter to the outside world.

### Questions

Question: You patch `mail.send`, but the function in `shop.py` still sends real mail. What is the likely reason?
Answer: `shop.py` imported the function by name, so the shop module holds its own reference to the original. The patch changed only the name in the mail module. Patch `shop.send`, because that is the name that the code looks up when it runs.

Question: Your mocked tests pass, but in production the call fails because a parameter was renamed. How could the tests have caught it?
Answer: A plain mock accepts any arguments. If the mock is created from the real class, with create_autospec in Python or from the type in Mockito, a call with a wrong name or a missing argument fails. A small integration test with the real object would also have found it.

Question: How do you test retry logic without waiting for a real network failure?
Answer: I give the code a double that raises a timeout on the first calls and then returns data, for example with a list as side_effect. Then I check the result and the number of calls. The pause between tries comes in as a parameter or a sleep function, so that the test does not wait.

Question: When is checking that a method was called a good test?
Answer: When the call itself is the effect that somebody outside notices, such as sending a mail, charging a card or publishing a message. For internal calls I check the result instead, because otherwise the test breaks with every refactoring.

## Designing code that is easy to test
Some code cannot be tested without tricks. The function opens a database connection, reads the clock, calls a web service, and somewhere in the middle there are four lines of real logic. The usual reaction is to patch everything. The better one is to change the design a little, because what makes code hard to test also makes it hard to change.

### What makes code hard to test

```python
import datetime
import json
import urllib.request


def is_offer_valid(offer_id):
    url = f"https://api.example.com/offers/{offer_id}"
    with urllib.request.urlopen(url) as answer:
        offer = json.load(answer)
    today = datetime.date.today().isoformat()
    return offer["active"] and offer["from"] <= today <= offer["to"]
```

The rule is only the last line, but to test it you need a server with the right offer on the right day. The function **reaches out** for what it needs: a server with a fixed address and the clock.

### Step 1: separate decisions from input and output

Put the decision into a **pure function**. Such a function works only with its arguments, returns a result and changes nothing else.

```python
def offer_is_valid(offer, today):
    return offer["active"] and offer["from"] <= today <= offer["to"]


offer = {"active": True, "from": "2031-03-01", "to": "2031-03-31"}
for day in ("2031-02-28", "2031-03-01", "2031-03-31", "2031-04-01"):
    print(day, offer_is_valid(offer, day))
```

Output:
```text
2031-02-28 False
2031-03-01 True
2031-03-31 True
2031-04-01 False
```

All boundaries are tested with no double at all. The rest, which fetches the offer and asks for the date, becomes a thin layer with nearly no logic. One integration test is enough for it. This structure has the name **functional core, imperative shell**: decisions in the middle, effects at the outside.

### Step 2: pass dependencies in

Some code must do both: ask, decide and act. Then give it its helpers from outside. This is **dependency injection**, and it needs no framework. A parameter is enough.

```python
class Offers:
    def __init__(self, fetch, today):
        self._fetch = fetch
        self._today = today

    def price(self, item, offer_id):
        offer = self._fetch(offer_id)
        valid = offer["from"] <= self._today() <= offer["to"]
        return offer["price"] if valid else item["price"]


stored = {7: {"from": "2031-03-01", "to": "2031-03-31", "price": 9}}
offers = Offers(fetch=stored.get, today=lambda: "2031-03-15")
print(offers.price({"price": 12}, offer_id=7))
```

Output:
```text
9
```

In production, `fetch` calls the web service and `today` asks the real clock. The objects are connected in **one place** at the start of the program. In the test a dictionary and a small function do the job.

### Other things that help

- **Return a value** instead of printing it or storing it in a global. The caller can print it.
- **Do no work in a constructor.** An object that opens a connection when it is created cannot be created in a test.
- **Avoid static calls and singletons** for things that have effects. They cannot be replaced from outside.
- **Split big functions.** If a test needs thirty lines of preparation, the function has several jobs.
- **Do not make private methods public for tests.** If a private method is so complicated that you want to test it alone, it is probably a class or function of its own.

### Not too much

You can overdo it. An interface with a single implementation, created only for a mock, is more code to read with no gain. Pass in what is slow, random or outside of your program. Call everything else directly. If a double is harder to understand than the real thing, use the real thing.

### Exercise

This function is hard to test. Change it so that the rule can be tested with plain values.

```python
import os
import time


def cleanup(folder):
    for name in os.listdir(folder):
        path = os.path.join(folder, name)
        if name.endswith(".tmp") and time.time() - os.path.getmtime(path) > 3600:
            os.remove(path)
```

### Solution

```python
def files_to_remove(files, now, max_age=3600):
    return [
        name
        for name, changed in files
        if name.endswith(".tmp") and now - changed > max_age
    ]


files = [("a.tmp", 100), ("b.tmp", 5000), ("c.txt", 100)]
print(files_to_remove(files, now=5000))
print(files_to_remove([("a.tmp", 1400)], now=5000))
```

Output:
```text
['a.tmp']
[]
```

The decision now takes a list of names and times. The second call shows the boundary: a file that is exactly 3600 seconds old stays. What is left outside reads the folder, calls this function and deletes the result.

### Key points

- Code is hard to test when it reaches out for the clock, the network or global objects.
- Put decisions into pure functions and keep input and output in a thin layer around them.
- Pass slow, random and outside things in as parameters.
- Do not add interfaces or public methods only for tests.

### Questions

Question: What is dependency injection, and how does it help testing?
Answer: An object gets the things that it needs from outside, through parameters or the constructor, instead of creating them itself. A test can then pass in a stub or a fixed clock, and production passes in the real parts. It needs no framework.

Question: A function reads from a database, calculates a discount and writes the result back. How would you make it testable?
Answer: I move the calculation into a pure function that takes data and returns the discount, and test it with many plain values. The rest is a thin layer that loads, calls the function and saves. I cover this layer with one or two integration tests against a real database.

Question: Should you test private methods?
Answer: Normally not directly. I test them through the public method that uses them, because then I can change the inside freely. If a private method is so complex that this is not enough, it probably deserves to be its own function or class with its own tests.

Question: Can code be designed too much for testing?
Answer: Yes. Interfaces with only one implementation, a mock for every class and layers that only pass calls along make code harder to read. I inject what is slow, random or outside of the program and use real objects for the rest.
