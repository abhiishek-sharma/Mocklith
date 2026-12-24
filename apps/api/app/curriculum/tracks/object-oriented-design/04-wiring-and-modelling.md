---
title: Wiring objects and modelling a domain
level: intermediate
---

## Dependency injection and testable objects
An object needs partners: a store, a mail sender, a clock. There are three ways to get them. It can create them itself, look them up in a global place, or receive them from outside. The third way is **dependency injection**. It sounds big, but it is mostly a constructor with parameters.

### Three ways compared

```python
class Mailer:
    def send(self, to, text):
        print("real mail to", to)


class SignupHidden:
    def register(self, email):
        Mailer().send(email, "Welcome")


class Signup:
    def __init__(self, mailer):
        self._mailer = mailer

    def register(self, email):
        self._mailer.send(email, "Welcome")


class FakeMailer:
    def __init__(self):
        self.sent = []

    def send(self, to, text):
        self.sent.append((to, text))


SignupHidden().register("mina@example.com")
fake = FakeMailer()
Signup(fake).register("mina@example.com")
print(fake.sent)
```

Output:
```text
real mail to mina@example.com
[('mina@example.com', 'Welcome')]
```

`SignupHidden` looks simple from outside: no parameters. But each test sends a real mail, and nothing in its signature warns you. `Signup` says openly what it needs.

### Forms of injection

| Form | How | When |
|---|---|---|
| Constructor | parameters at creation | the normal case, for partners that are always needed |
| Method | parameter of one call | the partner differs per call |
| Setter | set after creation | optional partners, or old frameworks |

Prefer the constructor. The object is complete from the start, the field can be `final`, and a long list of parameters shows that the class does too much. Seven partners are not a problem of injection. They are a message about responsibility.

A **service locator** is the second way from above: `locator.get("mailer")` inside the method. It avoids `new`, but the need stays hidden, and a missing entry shows up only at run time. Most teams avoid it.

### Who creates everything?

If nobody creates their own partners, someone else must. This happens in one place at the start of the program, the **composition root**. There, and only there, concrete classes are named and connected.

```python
class Settings:
    def __init__(self, test):
        self.test = test


class MemoryUsers:
    def __init__(self):
        self.emails = []


class SignupService:
    def __init__(self, users, send):
        self.users, self.send = users, send

    def register(self, email):
        if email in self.users.emails:
            return "known"
        self.users.emails.append(email)
        self.send(email, "Welcome")
        return "new"


def build(settings):
    log = []
    send = (lambda to, text: log.append(to)) if settings.test else print
    return SignupService(MemoryUsers(), send), log


service, log = build(Settings(test=True))
print(service.register("a@example.com"), service.register("a@example.com"), log)
```

Output:
```text
new known ['a@example.com']
```

For large programs, a **container** can do the connecting. It reads the types of the constructor parameters, creates the partners first, and hands them over. Frameworks in Java and C# do this. It saves typing. It also moves errors from the compiler to the start of the program, and it makes it harder to see what happens. Your classes should not know the container. If they work with a plain constructor call in a test, you have done it right.

### Lifetimes

The one who creates also decides how long an object lives:

- **Singleton**: one for the whole program, such as a pool of connections. It must be safe for several threads.
- **Scoped**: one per request, such as a transaction.
- **Transient**: a new one each time, for light objects with state.

A classic mistake: a singleton gets a request object in its constructor and keeps it for ever. The next users then see data of the first one. An object may only hold partners that live at least as long as itself.

### Test doubles

With injection, a test can use stand-ins. Their names are asked in interviews:

| Double | What it does |
|---|---|
| Dummy | fills a parameter, is never used |
| Stub | gives fixed answers |
| Fake | really works, but simply, such as a store in memory |
| Spy | records calls, the test looks at them afterward |
| Mock | knows the expected calls and fails if they differ |

Prefer to test **results** ("the user is stored") over **calls** ("save was called once"). Tests that fix each call break at every inner change, although nothing is wrong. Use spies and mocks for effects that leave the system, such as a mail. Do not replace value objects and simple partners with doubles. Use the real ones.

> If a test needs six mocks, the test is not the problem. The class talks to too many others.

### Exercise

`class Report: def lines(self): return [f"Report of {date.today()}", ...]` is hard to test. Change it in two ways, with a clock and with a plain value. Which one do you prefer here?

### Solution

```python
from datetime import date


def report_lines(day, sales):
    return [f"Report of {day.isoformat()}", f"Sales: {sum(sales)}"]


print(report_lines(date(2026, 3, 1), [10, 20]))
```

Output:
```text
['Report of 2026-03-01', 'Sales: 30']
```

You could pass a clock to the class: `Report(today=lambda: date(2026, 3, 1))`. Here the plain value is better. The report needs one day and not the ability to ask for the time. It also allows a report for last week. Pass a clock when an object lives long and needs the time again and again.

### Key points

- Injection means that an object receives its partners and does not create or search for them.
- Constructor injection makes needs visible and objects complete.
- One place at the start connects the concrete classes.
- An object must not hold a partner that lives shorter than itself.
- Test results where you can, and calls only for effects that leave the system.

### Questions

Question: What is dependency injection, and what are its advantages?
Answer: An object gets its partners from outside, mostly through its constructor. So its needs are visible, partners can be exchanged, for example by fakes in tests, and the class does not know how its partners are built. You can do it without any framework.

Question: Why is a service locator often called an anti-pattern?
Answer: The class asks a global object for its partners inside its methods. Its needs are not visible from outside, tests must prepare global state, and a missing partner is noticed only at run time.

Question: What is the difference between a stub and a mock?
Answer: A stub gives prepared answers so that the tested code can run, and the test checks the result. A mock has expectations about calls, and the test fails if they do not happen. Mocks tie the test closer to the inner steps.

Question: A singleton service holds an object with data of the current user. What can happen?
Answer: The object of the first request stays in the singleton, so other users see its data or share it between threads. Pass such data with each call, or give the service the same short lifetime.

## Modelling a domain: values, entities, aggregates and repositories
The **domain** is the part of the world that your program is about: shipping, medicine, games. In many programs, its rules are spread over screens and SQL statements. **Domain modelling** puts them into objects that use the words of the experts. If the experts say "a booking is confirmed", there is a method `confirm`, and not `set_status(3)`. This common set of words is called the **ubiquitous language**.

### Value objects

Some things are defined only by what they contain. Two notes of 10 euros are worth the same, and you do not care which one you have. Such a thing is a **value object**. It has no identity, it never changes, and two with equal content are equal.

```python
from dataclasses import dataclass


@dataclass(frozen=True)
class Money:
    cents: int
    currency: str

    def __add__(self, other):
        if self.currency != other.currency:
            raise ValueError("different currencies")
        return Money(self.cents + other.cents, self.currency)

    def share(self, parts):
        low, rest = divmod(self.cents, parts)
        return [Money(low + (i < rest), self.currency) for i in range(parts)]


print(Money(500, "EUR") + Money(250, "EUR") == Money(750, "EUR"))
print([part.cents for part in Money(1000, "EUR").share(3)])
try:
    Money(500, "EUR") + Money(250, "USD")
except ValueError as error:
    print(error)
```

Output:
```text
True
[334, 333, 333]
different currencies
```

The rules about money live in `Money`: no mixing of currencies, and no cent is lost when sharing. If you use plain numbers for everything, each place must know these rules. This habit is called **primitive obsession**. Good candidates for values are money, email address, date range, weight, coordinates and percent.

### Entities

Other things have an **identity** that stays while their data changes. A customer who marries and moves is still the same customer. Such a thing is an **entity**. Compare it by id, not by content.

| Point | Value object | Entity |
|---|---|---|
| Equal if | the content is equal | the id is equal |
| Changes | never, you make a new one | yes, over its life |
| Example | money, date range | customer, order |
| Life | belongs to something | has its own history |

The same thing can be one or the other. For a shop, a seat type is a value. For a theater, seat A7 is an entity, because its state matters.

In Java, if you define `equals` you must also define `hashCode`, so that equal objects have equal hash codes. Otherwise a set or map does not find them. Records do both for you.

### Aggregates

Some rules concern several objects together: "the total of an order is at most 5,000". If anyone can change a line directly, nobody checks the total. An **aggregate** is a group of objects that changes as a unit. One of them is the **root**, and all changes go through it.

```python
class Order:
    LIMIT = 5000

    def __init__(self, order_id):
        self.id = order_id
        self._lines = []
        self.state = "open"

    def total(self):
        return sum(price * count for _, price, count in self._lines)

    def add(self, product_id, price, count):
        if self.state != "open":
            raise ValueError("order is closed")
        if self.total() + price * count > self.LIMIT:
            raise ValueError("over the limit")
        self._lines.append((product_id, price, count))

    def confirm(self):
        if not self._lines:
            raise ValueError("empty order")
        self.state = "confirmed"


order = Order("o-1")
order.add("p-1", 1500, 2)
try:
    order.add("p-2", 2500, 1)
except ValueError as error:
    print(error, order.total())
order.confirm()
print(order.state)
```

Output:
```text
over the limit 3000
confirmed
```

Rules for aggregates:

- Load, change and save the whole aggregate together, in one transaction.
- Keep it small. If a customer aggregate held all orders, two orders at once would block each other.
- Refer to other aggregates by id (`product_id`), not by object.
- Rules between aggregates are kept a little later, with events.

### Repositories and services

A **repository** looks like a collection of aggregates: `get(id)`, `add(order)`, `open_orders()`. Behind it is a database, but the domain does not know. Have one repository per aggregate root, not one per table.

Some actions belong to no single object, such as moving money between two accounts. This is a **domain service**, a function or class without state. An **application service** or use case stands above. It loads, calls the domain and saves:

```text
confirm_order(order_id):
    order = orders.get(order_id)
    order.confirm()            <- the rule is here
    orders.save(order)
    events.publish(OrderConfirmed(order_id))
```

If all rules are in services and the entities have only getters and setters, you have an **anemic domain model**. It works for simple data entry. For rich rules it gives up the protection that objects offer.

> Do not use all of this for a list of contacts. Domain modelling pays off where rules are many and change often. Plain records and functions are right for the rest.

### Exercise

For a library: book title, physical copy, member, loan, loan period (from, to). Which are values and which are entities? Which aggregate protects the rule "a member has at most five open loans"?

### Solution

- Title data such as an ISBN is a value. The title in the catalog, with its changing description, is an entity.
- A physical copy is an entity, because copy 3 may be damaged and copy 4 not.
- Member and loan are entities. The period is a value.

The rule concerns a member and the open loans, so put both into one aggregate, `MemberAccount`, with a list of open loans. Closed loans go to a history outside, or the aggregate would grow for ever. The rule "one copy is lent only once" belongs to the copy. A loan touches both, so save both in one transaction, or reserve the copy first and give it back if the member has too many.

### Key points

- Use the words of the experts in class and method names.
- Value objects are equal by content and never change. Entities are equal by id and have a history.
- An aggregate protects rules over several objects, and all changes go through its root.
- Keep aggregates small, and refer to others by id.
- Rules belong into the domain objects, and services only coordinate.

### Questions

Question: What is the difference between an entity and a value object?
Answer: An entity has an identity that stays while its data changes, such as a customer, and is compared by id. A value object is defined by its content, such as an amount of money. It never changes, and two with equal content are equal.

Question: What do you gain by a Money type instead of a number?
Answer: Amount and currency stay together, mixing currencies is refused, and rules such as sharing without losing a cent live in one place. The type also shows in signatures what a number means, so it cannot be confused with a weight.

Question: What is an aggregate, and how large should it be?
Answer: A group of objects that is changed and saved as a unit through one root, so that a common rule is always true. It should be as small as the rule allows, because large ones load slowly and make users block each other.

Question: What is an anemic domain model?
Answer: Entities have only data with getters and setters, and all rules sit in service classes. Any code can bring the data into an invalid state. For simple data entry it is acceptable, but with many rules it loses the main advantage of objects.

Question: In Java you override equals but not hashCode. What happens?
Answer: Two equal objects can have different hash codes. A HashSet may then hold both, and a HashMap may not find an entry for an equal key, because it looks into another bucket. Always define both together from the same fields.
