---
title: Object-oriented design
group: foundations
summary: Divide a program into objects with clear jobs, so that changes stay small and safe.
aliases: OOP, OOD, SOLID, design patterns, low level design, object-oriented programming
---

# Basic

## Objects protect their own rules
An object joins data with the operations on that data. The main reason is not to group things but to protect rules. If an account's balance may never go below zero, let only the account change it, and check the rule there. This is encapsulation: other code asks the object to do something and does not reach into its data. When every part of a program can set the balance, the rule must be checked in every place, and one will be forgotten. A class with a getter and a setter for each field protects nothing, because anyone can still set any value. Offer operations with meaning, such as `withdraw`, in place of `set_balance`.

```python
class Account:
    def __init__(self):
        self._balance = 0

    def deposit(self, amount):
        if amount <= 0:
            raise ValueError("amount must be positive")
        self._balance += amount

    def withdraw(self, amount):
        if amount <= 0 or amount > self._balance:
            raise ValueError("not possible")
        self._balance -= amount

    @property
    def balance(self):
        return self._balance


account = Account()
account.deposit(50)
try:
    account.withdraw(80)
except ValueError as error:
    print(error, account.balance)
```

Output:
```text
not possible 50
```

Question: What is the difference between offering withdraw and offering set_balance?
Answer: Withdraw is an action with a rule, and the account can check it each time. With set_balance any code can store any number, so the rule must be repeated everywhere and is easily broken.

## Interfaces let you exchange parts
An interface says what an object can do, not how. Code that depends only on the interface works with every class that offers it. Calling the same method on different objects and getting the behavior that fits each one is called polymorphism. It removes long chains of `if` that ask for the type. To add a new kind, you write a new class, and the code that uses it does not change. Keep interfaces small, with only what the caller needs, because everyone who implements a large one must write methods nobody uses. Do not make an interface for a class that will only ever have one form, unless you need to replace it in tests or keep a border between modules.

```java
import java.util.List;

interface Shape {
    double area();
}

record Square(double side) implements Shape {
    public double area() { return side * side; }
}

record Rectangle(double width, double height) implements Shape {
    public double area() { return width * height; }
}

public class Main {
    static double total(List<Shape> shapes) {
        return shapes.stream().mapToDouble(Shape::area).sum();
    }
    public static void main(String[] args) {
        System.out.println(total(List.of(new Square(2), new Rectangle(2, 3))));
    }
}
```

Output:
```text
10.0
```

Question: You add a triangle to this program. What must change, and what stays the same?
Answer: You write a new class with an area method. The code that adds up the areas stays the same, because it only knows the interface and not the single shapes.

## Prefer has-a over is-a
Inheritance means that a class is a special kind of another: it gets all of the parent's data and methods. Composition means that a class has another object and uses it. Inheritance looks like an easy way to reuse code, but it ties the two closely. A change in the parent can break the child, and the child must offer everything the parent offers. A stack that inherits from a list also lets callers insert in the middle, which breaks the stack. With composition you show only the operations you want, and you can exchange the inner part. Use inheritance when the child can truly be used everywhere the parent is expected. For reuse alone, use composition.

```python
class Stack:
    def __init__(self):
        self._items = []  # has a list, is not a list

    def push(self, item):
        self._items.append(item)

    def pop(self):
        return self._items.pop()


class ListStack(list):  # is a list, with all its methods
    pass


good, bad = Stack(), ListStack()
print("insert" in dir(good), "insert" in dir(bad))
```

Output:
```text
False True
```

Question: Why is it a problem when a stack inherits from a list class?
Answer: It gets all list methods, such as insert at any position, so callers can break the rule that only the top may change. A stack that holds a list inside shows only push and pop.

# Intermediate

## One reason to change
The single responsibility principle says that a class should have one reason to change. A useful way to see it: who would ask for the change? If one class calculates a salary, writes it to the database and formats a report, then three groups of people can ask for changes, and each change can break the others' part. Split it, so that things which change together stay together. The sign of a good class is cohesion: its methods use the same data for the same purpose. Do not go too far. If one small feature needs changes in nine tiny classes, the code is split along the wrong lines. The aim is that a typical change touches one place.

```python
class Invoice:  # business rule
    def __init__(self, lines):
        self.lines = lines

    def total(self):
        return sum(count * price for count, price in self.lines)


class InvoiceText:  # how it looks
    def render(self, invoice):
        return f"Total: {invoice.total():.2f}"


print(InvoiceText().render(Invoice([(2, 4.5), (1, 10)])))
```

Output:
```text
Total: 19.00
```

Question: How can you tell that a class has too many responsibilities, without counting its lines?
Answer: Look at why it changes. If unrelated wishes from different people keep changing the same class, or groups of methods use different data, it has several jobs and should be split.

## Give an object what it needs
If a class creates its own database connection or mail client, you cannot use it without them. Tests then need a real database. Dependency injection turns this around: the object receives its helpers from outside, usually through the constructor. The dependency inversion principle adds a direction. Important business code should not depend on technical details. Both depend on an interface, and the business side decides what that interface looks like. You can then test with a simple replacement and change the mail provider in one place. You do not need a framework for this; passing an argument is enough. If a constructor needs ten helpers, the class probably does too much.

```python
class Signup:
    def __init__(self, mailer):  # received, not created here
        self.mailer = mailer

    def register(self, address):
        self.mailer.send(address, "Welcome")
        return "registered"


class FakeMailer:
    def __init__(self):
        self.sent = []

    def send(self, address, text):
        self.sent.append((address, text))


mailer = FakeMailer()
print(Signup(mailer).register("a@example.com"), mailer.sent)
```

Output:
```text
registered [('a@example.com', 'Welcome')]
```

Question: Why is a class that receives its mail client easier to test than one that creates it?
Answer: The test can pass a simple fake that records messages, so nothing is really sent and no server is needed. A class that creates its own client always uses the real one.

## Subtypes must keep promises
The Liskov substitution principle says that code written for a parent type must also work with every child type. It is about behavior and not only about method names. A child may not demand more than the parent, may not promise less, and must not surprise the caller. The classic sign of a break is a child that throws "not supported" for a method of the parent, or a caller that asks for the exact type before it acts. Example: a read-only file that inherits from a file with `write`. The compiler accepts it, and the program fails while it runs. The repair is usually to split the type: one interface for reading and another for writing, and each class offers only what it can keep.

```python
class Bird:
    def move(self):
        return "moves"


class FlyingBird(Bird):
    def fly(self):
        return "flies"


class Sparrow(FlyingBird):
    pass


class Penguin(Bird):  # not a FlyingBird, so no broken promise
    def move(self):
        return "swims"


print([bird.move() for bird in (Sparrow(), Penguin())])
print(hasattr(Penguin(), "fly"))
```

Output:
```text
['moves', 'swims']
False
```

Question: A subclass throws "not supported" in one of the methods it inherited. Why is that a design problem and not just a missing feature?
Answer: Callers that hold the parent type trust that the method works, and now they fail at run time or must check the exact class. The type promises too much, so the ability should be in its own interface.

# Advanced

## Patterns for behavior that varies
Design patterns are names for solutions that come up often. Learn the problem each one solves, not only its diagram. Strategy: a rule can be exchanged, such as how a price is calculated, so you pass it in. Observer: several parts must react to an event that the sender should know nothing about. Decorator: you add behavior around an object with the same interface, such as logging or caching. Factory: the choice of class is made in one place. In languages with functions as values, a strategy is often just a function, and a class hierarchy for it is too much. A pattern costs an extra step for each reader. Add it when a second or third variant really appears, since a simple `if` with two cases is often the better design.

```python
def no_discount(total):
    return total


def ten_percent(total):
    return total * 0.9


def with_minimum(rule, minimum):  # decorates another rule
    return lambda total: rule(total) if total >= minimum else total


def checkout(total, rule=no_discount):
    return round(rule(total), 2)


sale = with_minimum(ten_percent, minimum=50)
print(checkout(100, sale), checkout(20, sale), checkout(20))
```

Output:
```text
90.0 20 20
```

Question: When would you replace an if statement with a strategy, and when would you leave it?
Answer: Replace it when variants keep being added, are chosen from outside or must be tested alone. Leave it when there are two stable cases in one place, because the pattern would only add steps for the reader.

## Values, identities and borders
Some objects are defined by what they contain, such as an amount of money or a date range. These are value objects: two with the same content are equal, and they should never change. You make a new one instead. Put rules in them, for example that you cannot add euros to dollars. Then a wrong calculation is stopped early and not found in a report. Other objects have an identity that stays the same while their data changes, such as a customer. Compare those by id. Next, decide which objects change together. An order and its lines have a shared rule, such as a maximum total, so change the lines only through the order, and save them together. Large groups cause locks and slow loading, so keep them small and refer to others by id.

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


print(Money(500, "EUR") + Money(250, "EUR") == Money(750, "EUR"))
try:
    Money(500, "EUR") + Money(250, "USD")
except ValueError as error:
    print(error)
```

Output:
```text
True
different currencies
```

Question: What do you gain by using a Money type instead of a plain number for prices?
Answer: The amount and its currency stay together, and the type can refuse to mix currencies. Wrong calculations then fail at once, and the rule lives in one place instead of in every calculation.

## Working through a design task
In an interview you may be asked to design a parking garage or a card game in classes. Start with the use cases, not with nouns. For a garage: a car enters and gets a place, a car leaves and pays, someone asks for free places. Ask what is out of scope. Then name the few objects that these steps need, and for each say what it knows and which rule it protects. Walk through one use case and see who calls whom. Next, ask what is likely to change, such as prices or vehicle types, and put a border only there. Finally, think about two cars taking the last place at the same moment. A common mistake is a tree of vehicle classes that differ only in a name, where a simple size field would do.

```python
class Garage:
    def __init__(self, free_by_size):
        self.free = dict(free_by_size)
        self.tickets = {}

    def enter(self, plate, size):
        if plate in self.tickets or self.free.get(size, 0) == 0:
            return False
        self.free[size] -= 1
        self.tickets[plate] = size
        return True

    def leave(self, plate):
        self.free[self.tickets.pop(plate)] += 1


garage = Garage({"small": 1, "large": 1})
print(garage.enter("AB1", "small"), garage.enter("CD2", "small"))
garage.leave("AB1")
print(garage.enter("CD2", "small"))
```

Output:
```text
True False
True
```

Question: In the garage task, when would you create separate classes for car and truck, and when is a size field enough?
Answer: Separate classes make sense only if they behave differently, with different rules or actions. If they differ only in how much space they need, a size field is simpler and easier to change.
