---
title: Going further
level: intermediate
---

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

### Key points

- Look at why it changes.

### Questions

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

### Key points

- The test can pass a simple fake that records messages, so nothing is really sent and no server is needed.

### Questions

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

### Key points

- Callers that hold the parent type trust that the method works, and now they fail at run time or must check the exact class.

### Questions

Question: A subclass throws "not supported" in one of the methods it inherited. Why is that a design problem and not just a missing feature?
Answer: Callers that hold the parent type trust that the method works, and now they fail at run time or must check the exact class. The type promises too much, so the ability should be in its own interface.
