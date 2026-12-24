---
title: The SOLID principles
level: intermediate
---

## Single responsibility: one reason to change
SOLID is a set of five principles that help you to keep object-oriented code easy to change. Interviewers ask for them often, and many people can only recite the names. In these five lessons you see for each one a real problem, the repair, and the point where it goes too far.

The first is the **single responsibility principle** (SRP): a class should have one reason to change. A better way to say it is that a class should answer to one group of people. The finance team decides how pay is calculated. The office decides how the report looks. The database team decides how things are stored. If all three live in one class, a wish of one group can break the work of another.

### A class with three masters

```python
class PaySlip:
    def __init__(self, name, hours, rate):
        self.name, self.hours, self.rate = name, hours, rate

    def total(self):
        extra = max(0, self.hours - 160)
        return self.hours * self.rate + extra * self.rate // 2

    def as_text(self):
        return f"{self.name}: {self.total()}"

    def save(self, folder):
        with open(f"{folder}/{self.name}.txt", "w") as file:
            file.write(self.as_text())


print(PaySlip("Mina", 170, 20).as_text())
```

Output:
```text
Mina: 3500
```

It is short, and that is why nobody worries. Then things happen. The office wants a table in HTML. The files move to a cloud storage. Another country has other rules for overtime. Each change opens the same file, and each test for a calculation needs a folder.

### Dividing by reason

```python
class PaySlip:
    def __init__(self, name, hours, rate):
        self.name, self.hours, self.rate = name, hours, rate

    def total(self):
        extra = max(0, self.hours - 160)
        return self.hours * self.rate + extra * self.rate // 2


def as_text(slip):
    return f"{slip.name}: {slip.total()}"


def as_html(slip):
    return f"<tr><td>{slip.name}</td><td>{slip.total()}</td></tr>"


class MemoryArchive:
    def __init__(self):
        self.texts = {}

    def store(self, name, text):
        self.texts[name] = text


slip = PaySlip("Mina", 170, 20)
archive = MemoryArchive()
archive.store(slip.name, as_text(slip))
print(archive.texts, as_html(slip))
```

Output:
```text
{'Mina': 'Mina: 3500'} <tr><td>Mina</td><td>3500</td></tr>
```

The calculation can be tested with three numbers. A new form is a new function. The archive knows nothing about pay. The class `PaySlip` still has data **and** the rule that belongs to this data, so it did not become an empty bag.

### How to see several responsibilities

- The description needs "and": "it calculates the pay **and** writes the file".
- The imports are a mix: network, dates, HTML and SQL in one class.
- Different people ask for changes in it.
- In the history, commits for unrelated reasons touch it.
- A test for a small rule needs a database.

### The level matters

"One reason" depends on the height from which you look. A class `Invoice` that adds up lines, calculates tax and checks that it is not empty has one responsibility: the rules of an invoice. You do not need `TaxAdder`, `LineSummer` and `EmptyChecker`. Someone who cuts everything into classes with one method has only moved the complexity: now it lives between the classes, and no one sees the whole.

The principle also works for functions. A function that reads input, decides and prints has three jobs. Divide it into "decide", which returns a value, and the outer part that reads and prints. The deciding part is then easy to test. This split between rules and input or output is the most useful form of the principle.

| Too much in one | Good | Too thin |
|---|---|---|
| calculates, formats, stores, mails | invoice rules / view / storage | a class per line of code |
| hard to test | rules tested alone | tests know every small class |

### Coordination is a responsibility too

Something must still connect the parts: calculate, format, store. This is the job of a service or use case class, such as `ClosePayMonth`. It holds no rules about pay and no HTML. It only knows the order of the steps. This class will have several partners, and that is right.

> Do not divide in advance. Write the simple class, and divide when the second reason to change really arrives, or when a test hurts. At that moment you know where the border is.

### Exercise

This function has several reasons to change. Name them and divide it: `register(email, password)` checks that the email contains an @, hashes the password, inserts a row with SQL, sends a welcome mail, and prints "ok".

### Solution

Reasons: rules for valid input, security of passwords, storage, communication, and output.

```python
def check_email(email):
    if "@" not in email:
        raise ValueError("email is not valid")


class Registration:
    def __init__(self, users, hasher, mailer):
        self.users, self.hasher, self.mailer = users, hasher, mailer

    def register(self, email, password):
        check_email(email)
        self.users.append((email, self.hasher(password)))
        self.mailer(email, "Welcome")


users, mails = [], []
registration = Registration(users, lambda p: f"hash-{len(p)}",
                            lambda to, text: mails.append((to, text)))
registration.register("mina@example.com", "secret")
print(users, mails)
```

Output:
```text
[('mina@example.com', 'hash-6')] [('mina@example.com', 'Welcome')]
```

`Registration` keeps one job: the order of the steps. The hash function here is a stand-in for the test. The real program gives it a slow password hash, a database and a mail service. The print belongs to the screen that calls it.

### Key points

- A class should have one reason to change, which means one group of people who ask for changes.
- Separate rules from input, output and storage first. This brings the most.
- "And" in the description and mixed imports are signs.
- Coordinating steps is a responsibility of its own.
- Classes with a single line each are not the goal.

### Questions

Question: What does the single responsibility principle say?
Answer: A class should have only one reason to change, so it should serve one group of people or one part of the rules. Then a change for one purpose cannot break another, and the class is easier to test and to understand.

Question: Does SRP mean that a class should have only one method?
Answer: No. It may have many methods if they all serve the same purpose, such as the rules of an order. Cutting it into classes with one method each spreads one idea over many files and makes it harder to follow.

Question: How do you find out that an existing class has too many responsibilities?
Answer: Its description needs "and", its methods use separate groups of fields, its imports come from unrelated areas, and commits for different reasons touch it. Tests that need a database for a simple rule are also a clear sign.

Question: You separate calculation, formatting and saving. Where is the code that calls all three?
Answer: In a use case or service class that knows only the order of the steps. Its responsibility is coordination. It contains no calculation rules and no format details.

## Open-closed: add behavior without opening old code
The **open-closed principle** (OCP) says: software should be open for extension but closed for modification. In plain words: you can add a new kind of behavior by writing new code, and you do not have to change code that already works and is tested.

Why is this good? Each change of an old, central function can break all existing cases. It must be read, tested and reviewed again. If a new case is a new class or a new entry in a table, the old ones cannot be hurt.

### The usual problem

```python
def price(cents, customer):
    if customer == "student":
        return cents * 80 // 100
    elif customer == "partner":
        return cents * 70 // 100
    return cents


print(price(1000, "student"), price(1000, "partner"), price(1000, "guest"))
```

Output:
```text
800 700 1000
```

With two cases, this is the best code. Now marketing invents something every month: a spring sale, a price for groups, a bonus after ten orders. The function grows to 200 lines, and every new rule can disturb the others.

### Making a place for extension

Find what varies, give it one shape, and let the stable part work with this shape.

```python
def student(cents, count):
    return cents * 80 // 100


def group_of_ten(cents, count):
    return cents * 85 // 100 if count >= 10 else cents


def spring_sale(cents, count):
    return cents - 100


class PriceList:
    def __init__(self, rules):
        self.rules = rules

    def best_price(self, cents, count=1):
        return min([cents, *(rule(cents, count) for rule in self.rules)])


prices = PriceList([student, group_of_ten])
print(prices.best_price(1000), prices.best_price(1000, 10))
more = PriceList([group_of_ten, spring_sale])
print(more.best_price(1000), more.best_price(1000, 10))
```

Output:
```text
800 800
900 850
```

`PriceList` is closed: it does not change when a rule comes. It is open: any function that takes a price and a count can be added. The question "which rules are active?" moved to one place, the list. In Java, the rule would be an interface with one method, and the caller would pass objects or lambdas.

### Something always changes

Somewhere the program must decide which rules exist. This may be a list at the start of the program, a table, or a configuration file. That place is not closed, and this is fine. The gain is that it is a single, simple place, without logic.

You also cannot be closed against every change. If the rule needs the customer's age tomorrow, the shape `(cents, count)` is too narrow, and all rules must change. You close a design against the kind of change that you expect. So the real skill is to guess what will vary. Look at the past: what changed three times will change a fourth time.

### Ways to extend

| Way | Extension is | Example |
|---|---|---|
| Interface and new class | a class | payment methods, file formats |
| Functions in a list or table | a function | price rules, checks |
| Subclass that fills in steps | an override | a framework's base class |
| Wrapping an object | a wrapper | logging, caching |
| Events | a new listener | actions after an order |

Several design patterns in the next chapters are ready answers to OCP: strategy, decorator, observer, template method.

### When not to use it

A place for extension has a cost: one more idea for each reader, and a jump when you follow the code. If it is never used, you pay for nothing. This is called **speculative generality**. The rule of three helps. The first time, write it directly. The second time, accept the repeated form. The third time, build the place for extension, because now you know what the cases have in common.

Changing old code is not forbidden either. A bug must be repaired in the old code. And when the shape was wrong, change it. Tests make this safe.

> OCP is not "never touch a file again". It is "the changes that come every month should not go through the heart of the program".

### Exercise

A function exports data: `if kind == "csv": ... elif kind == "json": ...`. Other teams want to add formats without changing your module. Design it so that they can register their own format.

### Solution

```python
import json

exporters = {}


def exporter(name):
    def register(function):
        exporters[name] = function
        return function
    return register


@exporter("json")
def as_json(rows):
    return json.dumps(rows)


@exporter("csv")
def as_csv(rows):
    return "\n".join(",".join(map(str, row)) for row in rows)


def export(rows, name):
    if name not in exporters:
        raise ValueError(f"no format {name}, only {sorted(exporters)}")
    return exporters[name](rows)


@exporter("lines")
def as_lines(rows):
    return " | ".join(str(row[0]) for row in rows)


data = [[1, "tea"], [2, "milk"]]
print(export(data, "csv"))
print(export(data, "lines"))
```

Output:
```text
1,tea
2,milk
1 | 2
```

The decorator puts each function into a table under its name. Another team writes its function in its own module and registers it. `export` never changes. The price is that you cannot see all formats in one place, so the error message lists them.

### Key points

- New behavior should be new code and not a change in a tested center.
- Find what varies, give it one shape, and let the stable part use this shape.
- One simple place still decides which variants are active.
- You can be closed only against changes that you expect.
- Wait for the third case before you build a place for extension.

### Questions

Question: What does "open for extension, closed for modification" mean in practice?
Answer: A new case, such as a payment method, is added as a new class or function that fits an existing interface. The code that uses the interface stays as it is, so old cases cannot break and need no new tests.

Question: Is every if statement a violation of the open-closed principle?
Answer: No. An if with a few stable cases in one place is simple and clear. It becomes a problem when cases are added often, or when the same chain of cases appears in several places.

Question: You add an interface so that code is open for extension, and there is only one implementation for years. Was it right?
Answer: Probably not, unless it served as a border for tests or outside libraries. It cost each reader an extra step without a gain. It is better to extract the interface when a second or third case appears.

Question: Can a program be closed against all changes?
Answer: No. The chosen interface fits only some kinds of change. If a rule suddenly needs other input, the interface itself must change. You choose the direction in which changes are likely, often by looking at past ones.

## Liskov substitution: subtypes must keep promises
You have a function that works with any `Bird` and calls `fly()`. Someone adds `class Penguin(Bird)` whose `fly()` raises an error. The program compiles, tests of `Bird` pass, and one day the function gets a penguin. The **Liskov substitution principle** (LSP) forbids this: wherever a supertype is expected, you must be able to use a subtype without surprises for the caller.

Notice what this says. It is not about having the same methods. It is about keeping the same **promises**.

### What a promise contains

A method has a contract with its caller. It has three parts:

- **Precondition**: what the caller must make sure of before the call, such as "amount is positive".
- **Postcondition**: what the method guarantees afterward, such as "the balance is lower by the amount".
- **Invariant**: what is always true for the object.

For a subtype, the rules are:

| Part | A subtype may | A subtype must not |
|---|---|---|
| Precondition | accept more | demand more |
| Postcondition | guarantee more | guarantee less |
| Invariants | add its own | break those of the supertype |
| Errors | raise the same or special forms of them | raise new, unexpected kinds |

Imagine a taxi service that takes one to four people and always comes within 10 minutes. A partner that takes up to six and comes in 5 is a fine replacement. One that takes only two, or comes in 30 minutes, is not.

### The square and the rectangle

In mathematics, a square is a rectangle. In code with setters, it is not:

```python
class Rectangle:
    def __init__(self, width, height):
        self.width, self.height = width, height

    def set_width(self, value):
        self.width = value

    def area(self):
        return self.width * self.height


class Square(Rectangle):
    def __init__(self, side):
        super().__init__(side, side)

    def set_width(self, value):
        self.width = self.height = value


def widen(shape):
    height = shape.height
    shape.set_width(10)
    return shape.area() == 10 * height


print(widen(Rectangle(2, 3)), widen(Square(3)))
```

Output:
```text
True False
```

`widen` trusts a promise of `Rectangle`: setting the width leaves the height alone. The square cannot keep this and stay a square. The solution is not a trick inside `Square`. Either make both unchangeable, so that no method can break the promise, or do not relate them and let both keep a small interface `Shape` with `area()`.

This shows an important point. Whether B is a proper subtype of A depends on the **operations** of A and not on the words in real life.

### Typical violations

- A method raises "not supported". A read-only list that offers `add` and refuses each call is the well-known example.
- A method does nothing, silently. The caller believes that something was saved.
- The subclass demands more: `save(text)` works with any text above, but one subclass refuses texts over 100 letters.
- The result has another meaning: a `find` that returns nothing in one class and raises an error in another.
- The caller asks for the type: `if isinstance(channel, FaxChannel): ...`. This is a sign that somebody met a violation and built a way around it.

### Repairing the hierarchy

Divide the promise, so that each class promises only what it can keep.

```python
class Account:
    def __init__(self, balance):
        self.balance = balance


class Withdrawable(Account):
    def withdraw(self, amount):
        if amount > self.balance:
            raise ValueError("not enough")
        self.balance -= amount


class Checking(Withdrawable):
    pass


class FixedTerm(Account):
    """Money is locked until the end, so there is no withdraw at all."""


def pay_rent(account: Withdrawable, amount):
    account.withdraw(amount)
    return account.balance


print(pay_rent(Checking(900), 700))
print(hasattr(FixedTerm(900), "withdraw"))
```

Output:
```text
200
False
```

Now `pay_rent` asks for a `Withdrawable`. A type checker refuses a `FixedTerm` before the program runs. In the first design, the error would have come at night, on the day when the rent is due.

### Checking it with tests

Write the promises of the supertype as tests, and run the same tests for each subtype. This is called a **contract test**. For a storage: "what I save, I can load", "an unknown key returns nothing", "saving twice keeps the last value". Each new implementation must pass them. It is the most practical use of this principle, and it works for interfaces as well as for superclasses.

> The compiler checks names and types. It cannot check meaning. LSP is about the part that the compiler does not see.

### Exercise

A `Cache` interface promises: "`get` returns the value saved with `put`, or nothing if the key is unknown or was removed to make space." Does a cache that always returns nothing keep this promise? And one that raises an error for unknown keys?

### Solution

The first one does. The promise allows an entry to be removed at any time, so a caller must always handle "nothing". A cache that never keeps anything is slow but correct, and it is useful for tests. The second one breaks the promise, because callers do not expect an error and will crash. This shows that the exact words of the contract decide, and that a good contract also names the empty case.

### Key points

- A subtype must work everywhere the supertype is expected, without surprises.
- It may demand less and guarantee more, never the reverse.
- Whether "is a" is true depends on the operations, not on real life.
- "Not supported", empty methods and questions for the type are signs of a violation.
- Run the same contract tests for every implementation.

### Questions

Question: State the Liskov substitution principle in your own words.
Answer: If code works with a type, it must also work with each of its subtypes, without knowing which one it got. So a subtype keeps all promises of its supertype: it accepts at least the same input and guarantees at least the same results.

Question: Why is a mutable Square not a good subclass of Rectangle?
Answer: A rectangle promises that width and height can be set separately. A square must change both, so code that sets only the width gets a wrong height and area. With unchangeable shapes the problem disappears, because no operation breaks the promise.

Question: A subclass overrides a method and throws an exception for "not supported". What does this tell you?
Answer: The supertype promises too much for this subclass, so the hierarchy is cut in the wrong way. Divide the interface into smaller promises, and let the class keep only those that it can.

Question: May a subclass accept a wider range of inputs than its superclass?
Answer: Yes. Every caller that follows the rules of the superclass is still served. The dangerous direction is to accept less, because callers that did everything right would then fail.

## Interface segregation: small promises for each user
An office buys one device that prints, scans and faxes. The software has one interface `Machine` with `print`, `scan` and `fax`. Then someone adds a simple printer. It must implement three methods, and two of them can only fail. The **interface segregation principle** (ISP) says: no client should be forced to depend on methods that it does not use.

### The fat interface

A fat interface hurts on both sides.

- **Those who implement it** must write methods that make no sense for them. This leads directly to violations of the last principle.
- **Those who use it** get more than they need. A class that only prints depends on the fax methods too. If the signature of `fax` changes, it must be compiled and tested again, although it never faxes.
- **Tests** need a stand-in for ten methods, when one is used.

### Cutting by user

```java
interface Printer { String print(String text); }

interface Scanner { String scan(); }

class SimplePrinter implements Printer {
    public String print(String text) { return "printed " + text; }
}

class OfficeDevice implements Printer, Scanner {
    public String print(String text) { return "printed fast " + text; }
    public String scan() { return "page 1"; }
}

class InvoiceJob {
    private final Printer printer;
    InvoiceJob(Printer printer) { this.printer = printer; }
    String run() { return printer.print("invoice 7"); }
}

class CopyJob {
    static <T extends Printer & Scanner> String copy(T device) {
        return device.print(device.scan());
    }
}

public class Main {
    public static void main(String[] args) {
        OfficeDevice device = new OfficeDevice();
        System.out.println(new InvoiceJob(new SimplePrinter()).run());
        System.out.println(new InvoiceJob(device).run());
        System.out.println(CopyJob.copy(device));
        Printer tiny = text -> "test " + text;
        System.out.println(new InvoiceJob(tiny).run());
    }
}
```

Output:
```text
printed invoice 7
printed fast invoice 7
printed fast page 1
test invoice 7
```

`InvoiceJob` says honestly what it needs: something that prints. `OfficeDevice` keeps two promises. `CopyJob` needs both and says so with `T extends Printer & Scanner`. In the last lines, a test double is a single lambda, because the interface has only one method.

### Who owns the interface?

The most useful view of this principle: an interface belongs to the **client**, the class that uses it, and not to the class that implements it. Ask "what does the invoice job need?" and write exactly that. The implementation then fits one or several such needs. So the names of small interfaces often describe a role: `Printer`, `PriceSource`, `Clock`, `UserFinder`.

Many libraries follow this. Java has `Comparable`, `Iterable`, `Runnable` and `AutoCloseable`, each with one main method. Because they are so small, thousands of classes can keep them.

### In Python

Python needs no declaration, so a function depends only on the methods that it calls. With a `Protocol` you can write this need down:

```python
from typing import Protocol


class PriceSource(Protocol):
    def price_of(self, product_id: str) -> int: ...


def basket_total(product_ids, prices: PriceSource):
    return sum(prices.price_of(product_id) for product_id in product_ids)


class Shop:
    """A large class with many other methods."""
    def __init__(self, table):
        self.table = table

    def price_of(self, product_id):
        return self.table[product_id]

    def rename(self, product_id, name): ...
    def order_more(self, product_id, count): ...


print(basket_total(["tea", "tea", "milk"], Shop({"tea": 300, "milk": 120})))
```

Output:
```text
720
```

`basket_total` works with the large shop, and with any small test class that has `price_of`. `Shop` does not mention `PriceSource` at all.

### Reading and writing apart

A frequent and useful cut is between reading and changing. A report should get a `UserReader` with `find` and `list`, not a repository that can also delete. The type then says that the report cannot change anything. This prevents mistakes and makes a review easier. It also prepares the ground if reading and writing use different databases one day.

### How far to go

One method per interface everywhere is as bad as one for everything. Cut by **use**: methods that are always used together belong together. `open` and `close`, or `add` and `remove`, are pairs. If every client uses both, one interface is right. Signs that you should cut are empty methods, "not supported" errors, and clients that use only a third of it.

| Principle | The question it asks |
|---|---|
| Single responsibility | Why does this class change? |
| Interface segregation | What does this client need? |

A class can have one responsibility and still be offered through two interfaces to two kinds of clients.

> If a large interface comes from a library, do not spread it through your code. Write the small interface that you need, and one class that passes the calls on.

### Exercise

`interface Vehicle { drive(); fly(); sail(); refuel(); }` is implemented by Car, Plane, Boat, AmphibiousCar and Bicycle. Cut it, and list which class keeps which promise. Which methods can stay together?

### Solution

- `Drivable` with `drive`: Car, AmphibiousCar, Bicycle, and also Plane if it must roll on the ground.
- `Flyable` with `fly`: Plane.
- `Sailable` with `sail`: Boat, AmphibiousCar.
- `Refuelable` with `refuel`: Car, Plane, Boat, AmphibiousCar. Not the bicycle, so it may not be mixed with `drive`.

No two methods can stay together here, because for each pair at least one class has only one of them, or the clients differ: a gas station needs only `Refuelable`.

### Key points

- Clients should depend only on the methods that they use.
- An interface belongs to its user. Name it after the role that is needed.
- Fat interfaces force empty methods and make tests heavy.
- Separate reading from changing where clients only read.
- Keep methods together that are always used together.

### Questions

Question: What is the interface segregation principle?
Answer: No client should depend on methods that it does not use. So prefer several small interfaces, each for one role, over one large one. A class can implement several of them.

Question: How is it connected with the Liskov substitution principle?
Answer: A fat interface forces classes to implement methods that they cannot support, so they throw errors or do nothing, which breaks substitution. Small interfaces let each class promise only what it can keep.

Question: How do small interfaces help in tests?
Answer: The stand-in needs only the one or two methods that the tested class really uses, often a single lambda. With a large interface you must write or generate many methods that play no role.

Question: How do you decide where to cut an interface?
Answer: By its clients. Methods that the same clients always use together stay together. Where one group of clients uses only a part, or an implementation cannot support a part, there is a natural border, for example between reading and writing.

## Dependency inversion: depend on what you need, not on who does it
A class `OrderService` decides when an order is complete. This rule is the heart of the shop. Inside, it writes `self.db = SqlDatabase("10.0.0.5")`. So the most important code depends on a detail: a certain database at a certain address. You cannot test the rule without the database, and you cannot change the database without touching the rule.

The **dependency inversion principle** (DIP) says two things:

1. Modules with high-level rules should not depend on low-level details. Both should depend on abstractions.
2. Abstractions should not depend on details. Details should depend on abstractions.

### What is inverted

Look at the arrows, which mean "knows about":

```text
before:   OrderService ------> SqlDatabase

after:    OrderService ------> <<interface>> OrderStore
                                     ^
                                     |
                               SqlOrderStore
```

Before, the rule knew the detail. After, the detail knows an interface that belongs to the rule. The arrow at the bottom points up. That is the inversion. The calls at run time still go from the service to the database. What changed is who must know whom in the code.

The place of the interface matters. `OrderStore` lives with the order rules and speaks their language: `save(order)`, `open_orders()`. If it lived with the database and spoke of tables and connections, nothing would be inverted.

### In code

```python
class OrderService:
    def __init__(self, store, clock):
        self.store = store
        self.clock = clock

    def close_old(self, days):
        limit = self.clock() - days
        closed = []
        for order_id, day in self.store.open_orders():
            if day < limit:
                self.store.close(order_id)
                closed.append(order_id)
        return closed


class MemoryStore:
    def __init__(self, orders):
        self.orders = dict(orders)

    def open_orders(self):
        return sorted(self.orders.items())

    def close(self, order_id):
        del self.orders[order_id]


store = MemoryStore({"o1": 100, "o2": 118})
service = OrderService(store, clock=lambda: 120)
print(service.close_old(days=10), store.orders)
```

Output:
```text
['o1'] {'o2': 118}
```

The service does not import a database or ask the system for the date. The time is a detail too! With a clock that is passed in, the test can be "on day 120" at any time, and gives the same result tomorrow.

### Inversion, injection and containers

Three terms are often mixed up:

| Term | What it is |
|---|---|
| Dependency inversion | a principle: rules depend on abstractions that they own |
| Dependency injection | a technique: an object gets its partners from outside |
| Inversion of control | a wide idea: a framework calls your code, not the reverse |

You can inject a concrete database class through the constructor. Then you have injection without inversion. In the example you see both. The next chapter treats injection in detail.

### Ports and adapters

At the scale of a whole application, this principle gives a well-known form. The rules are in the center and define **ports**, the interfaces that they need. Around it are **adapters**: one for the database, one for mail, one for the web. The center imports nothing from outside. This form is called **hexagonal** or ports and adapters architecture, and **clean architecture** is a close relative. The gain: all rules can be tested in milliseconds, and a database or framework can be replaced with work in one place.

### Where to stop

Not every class needs an interface. Depend directly on things that are stable: the standard library, text, lists, your own value objects. Invert where a detail is likely to change, is slow, or lies outside of your control: databases, networks, time, random numbers, files, other teams.

A sign of too much is a pair of `UserService` and `UserServiceImpl` for each class, with no second implementation and no border behind it. This follows the letter and not the reason.

> Ask of each import in your rule code: "Would the business people know this word?" They know orders and prices. They do not know drivers and connection pools.

### Exercise

A `FraudCheck` creates an `HttpClient` inside and asks a partner's web service for a score. It then refuses payments above a score of 80. Change it so that the rule can be tested without a network. Who defines the interface, and in which words?

### Solution

```python
class FraudCheck:
    def __init__(self, score_of):
        self.score_of = score_of

    def allows(self, payment):
        return self.score_of(payment["card"]) <= 80


scores = {"card-1": 20, "card-2": 95}
check = FraudCheck(scores.get)
print(check.allows({"card": "card-1"}), check.allows({"card": "card-2"}))
```

Output:
```text
True False
```

The rule defines what it needs: a score for a card. It speaks of scores and not of requests or status codes. The class that talks to the partner is an adapter. It lives outside, handles time limits and errors, and is tested separately. Decide in the rule what happens when no score can be obtained, because that is a business decision.

### Key points

- Rules should not know details. Both depend on an interface that belongs to the rules.
- The inversion is in the direction of the code dependency, not of the calls.
- Injection is the technique, inversion is the principle.
- Time, random numbers, network and files are details too.
- Depend directly on stable things. Do not make an interface for each class.

### Questions

Question: What is inverted in dependency inversion?
Answer: The direction of the code dependency. Normally, high-level code knows the low-level class that it calls. With the interface owned by the high-level code, the low-level class must know and fulfill this interface, so its arrow points up.

Question: What is the difference between dependency inversion and dependency injection?
Answer: Inversion is a design principle about depending on abstractions that belong to the rules. Injection is a way of giving an object its partners from outside, for example through the constructor. Injection helps to do inversion, but you can inject concrete classes without inverting anything.

Question: Why would you pass a clock into a class?
Answer: The current time is a hidden input that changes at each run. With a clock from outside, tests can set any day and always get the same result, and the rule can also be calculated for past dates.

Question: Name all five SOLID principles in one sentence each.
Answer: Single responsibility: one reason to change. Open-closed: add behavior with new code. Liskov substitution: subtypes keep the promises of their supertype. Interface segregation: clients depend only on what they use. Dependency inversion: rules and details both depend on abstractions.
