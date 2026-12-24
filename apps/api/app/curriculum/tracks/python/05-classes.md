---
title: Classes and objects
level: intermediate
---

## Classes, instances and self
You keep a bank account as a dict with a balance, and you have three functions that take this dict. Nothing connects them. Any code can set the balance to a negative number, and a reader must guess which functions belong to the data. A **class** puts the data and the functions that work on it into one new type.

```python
class Account:
    def __init__(self, owner, balance=0):
        self.owner = owner
        self.balance = balance

    def deposit(self, amount):
        if amount <= 0:
            raise ValueError("amount must be positive")
        self.balance += amount


mina = Account("Mina", 100)
omar = Account("Omar")
mina.deposit(50)
print(mina.balance, omar.balance)
print(type(mina).__name__, isinstance(mina, Account))
```

Output:
```text
150 0
Account True
```

- `class Account:` defines the type. Class names use capitals at the start of each word.
- `Account("Mina", 100)` creates an **instance**, which is one object of that type.
- `__init__` runs right after the object was created and fills it. The two underscores on each side mark names with a special meaning for Python.
- `self.owner` is an **attribute**, a name that lives in this one object.
- `deposit` is a **method**, a function that belongs to the class.

### What self is

`self` is the object that the method was called on. `mina.deposit(50)` does the same as `Account.deposit(mina, 50)`. Python finds the function in the class and passes the object as the first argument. That is why every normal method has `self` first. If you forget it, the call fails with "takes 1 positional argument but 2 were given". The name `self` is only a custom, but everybody follows it.

Attributes can be added at any time by assigning to them. This freedom has a price: a spelling mistake like `self.balence = 5` creates a new attribute and no error. So create all attributes in `__init__`, even if some start as `None`.

### Data in the object and data in the class

A name that you assign directly in the class body belongs to the class, and all instances share it.

```python
class Ticket:
    price = 12
    tags = []

    def __init__(self, seat):
        self.seat = seat


a, b = Ticket("A1"), Ticket("B7")
Ticket.price = 15
print(a.price, b.price)
a.price = 5
print(a.price, b.price, vars(a))
a.tags.append("vip")
print(b.tags)
```

Output:
```text
15 15
5 15 {'seat': 'A1', 'price': 5}
['vip']
```

When you **read** `a.price`, Python looks in the object first, then in the class, then in its parents. When you **assign** `a.price = 5`, the value goes into the object and hides the one from the class. `vars(a)` shows the dict in which the object keeps its own attributes.

The last line is a trap. `a.tags.append` changes the one list that belongs to the class, so `b` sees it. A list or dict that belongs to one object must be created in `__init__`. A class attribute is right for constants and for values that really are shared.

### Showing an object

By default, `print(mina)` shows something like `<__main__.Account object at 0x...>`. Define `__repr__` to return a useful text. It is what you see in lists, in the debugger and in error messages, so write one for every class that holds data. If you also define `__str__`, then `print` and f-strings use that one, meant for users.

### Names with an underscore

Python has no private attributes. A name such as `_cache` says "this is internal, do not rely on it". Nothing stops you, but you break an agreement if you use it from outside. Two leading underscores, as in `self.__pin`, make Python rename the attribute to `_Account__pin`. This avoids clashes with names in subclasses. It is not a security measure.

### When you need a class

Use one when several values belong together and need rules, or when you have many objects with the same behavior. If a class has only `__init__` and one method, a function is probably enough. If it only holds values, a dataclass is shorter.

### Exercise

Write a class `Timer` for a kitchen. It starts with a number of seconds. `tick(seconds=1)` lowers the rest, but never below 0. `done()` says whether the rest is 0. `repr` shows `Timer(left=5)`.

### Solution

```python
class Timer:
    def __init__(self, seconds):
        self.left = seconds

    def tick(self, seconds=1):
        self.left = max(0, self.left - seconds)

    def done(self):
        return self.left == 0

    def __repr__(self):
        return f"Timer(left={self.left})"


timer = Timer(6)
timer.tick()
print(timer, timer.done())
timer.tick(10)
print(timer, timer.done())
```

Output:
```text
Timer(left=5) False
Timer(left=0) True
```

The rule "never below 0" is written once, inside the class. No caller can forget it.

### Key points

- A class is a type, and an instance is one object of that type with its own attributes.
- `obj.method(x)` is the same as `Class.method(obj, x)`, so `self` is the object.
- Reading looks in the object and then in the class. Assigning always writes to the object.
- A mutable value in the class body is shared by all instances. Create it in `__init__`.
- One leading underscore means internal, and it is only an agreement.

### Questions

Question: What is self in Python?
Answer: It is the instance on which the method was called. Python passes it as the first argument, so account.deposit(5) is the same as Account.deposit(account, 5). self is a normal parameter with a customary name, not a keyword.

Question: What is the difference between a class attribute and an instance attribute?
Answer: A class attribute is stored once in the class and seen by all instances. An instance attribute is stored in the object. Reading checks the object first, and assigning through the object creates an instance attribute that hides the one of the class.

Question: All your cart objects show the same items. What is the likely mistake?
Answer: The list was written in the class body, as in items = [], so there is only one list for all carts. I create it in __init__ with self.items = [], and then each object has its own.

Question: Does Python have private attributes?
Answer: Not in a strict sense. A single leading underscore tells others not to use the name. Two leading underscores change the name to include the class name, which avoids clashes in subclasses, but it can still be reached.

## Properties, class methods and static methods
Not every function in a class works on one object in the same way. This lesson covers three tools: attributes that are calculated, methods that work on the class, and methods that need neither.

### Properties

You have a class with the attribute `price`, and other code uses it everywhere. Now you must refuse negative prices. In some languages you would have to change every use to `set_price(...)`. Python lets you put a method behind an attribute, and the users of the class do not notice.

```python
class Product:
    def __init__(self, name, price):
        self.name = name
        self.price = price

    @property
    def price(self):
        return self._price

    @price.setter
    def price(self, value):
        if value < 0:
            raise ValueError("price cannot be negative")
        self._price = value

    @property
    def label(self):
        return f"{self.name} ({self.price})"


lamp = Product("lamp", 25)
lamp.price = 30
print(lamp.label)
try:
    lamp.price = -1
except ValueError as error:
    print(error)
try:
    lamp.label = "x"
except AttributeError:
    print("label cannot be set")
```

Output:
```text
lamp (30)
price cannot be negative
label cannot be set
```

`@property` turns the method `price` into something you read without parentheses. `@price.setter` marks the method that runs on assignment. The real value lives in `self._price`. If the setter wrote to `self.price`, it would call itself until Python stops with a `RecursionError`.

Note that `__init__` also assigns to `self.price`, so the check runs for new objects too. `label` has no setter, so it can only be read. It is calculated each time, which means that it can never be out of date.

Start with a plain attribute. Add a property on the day when you need a rule. Since the way to use it stays the same, there is no reason to write getters and setters in advance, as is common in Java.

Keep properties cheap. A reader expects `obj.name` to be fast and free of surprises. If it asks a database, make it a method with a verb in its name. For a value that is slow to calculate and does not change, `functools.cached_property` calculates it once and stores it in the object.

### Class methods

A **class method** gets the class as its first argument, by custom called `cls`. Its main use is an extra way to create objects.

```python
class Date:
    def __init__(self, year, month, day):
        self.parts = (year, month, day)

    @classmethod
    def from_text(cls, text):
        return cls(*map(int, text.split("-")))

    @staticmethod
    def is_leap(year):
        return year % 4 == 0 and (year % 100 != 0 or year % 400 == 0)

    def __repr__(self):
        return f"{type(self).__name__}{self.parts}"


class Holiday(Date):
    pass


print(Date.from_text("2026-05-17"))
print(Holiday.from_text("2026-12-31"))
print(Date.is_leap(2028), Date.is_leap(2100))
```

Output:
```text
Date(2026, 5, 17)
Holiday(2026, 12, 31)
True False
```

A class can have only one `__init__`, so methods like `from_text`, `from_json` or `from_row` are the way to offer several. `map(int, ...)` turns each part into an int, and the star spreads the three numbers into arguments.

Why `cls(...)` and not `Date(...)`? Look at `Holiday`. It inherits everything from `Date`, and `Holiday.from_text` passes `Holiday` as `cls`. So you get a `Holiday`. With the fixed name `Date`, you would get the wrong type.

### Static methods

A **static method** gets neither the object nor the class. `is_leap` is a plain function that lives in the class because it belongs to the subject. You can call it through the class or an object. If a function has no close link to the class, put it in the module instead.

| Kind | First argument | Typical use |
|---|---|---|
| normal method | the object, `self` | read or change one object |
| class method | the class, `cls` | create objects in another way, class-wide data |
| static method | nothing | a helper that belongs to the subject |

### Exercise

Write a class `Temperature` that stores degrees Celsius. Values below -273.15 raise a `ValueError`. The property `fahrenheit` can be read and set. The class method `from_fahrenheit` creates an object. `Temperature.from_fahrenheit(212).celsius` is 100.0.

### Solution

```python
class Temperature:
    def __init__(self, celsius):
        self.celsius = celsius

    @property
    def celsius(self):
        return self._celsius

    @celsius.setter
    def celsius(self, value):
        if value < -273.15:
            raise ValueError("below absolute zero")
        self._celsius = value

    @property
    def fahrenheit(self):
        return self.celsius * 9 / 5 + 32

    @fahrenheit.setter
    def fahrenheit(self, value):
        self.celsius = (value - 32) * 5 / 9

    @classmethod
    def from_fahrenheit(cls, value):
        return cls((value - 32) * 5 / 9)


water = Temperature.from_fahrenheit(212)
print(water.celsius)
water.fahrenheit = 32
print(water.celsius, water.fahrenheit)
```

Output:
```text
100.0
0.0 32.0
```

Only one value is stored. The other is always calculated from it, so the two can never disagree.

### Key points

- A property runs a method when an attribute is read or set, and callers do not see a difference.
- Begin with a plain attribute, and change it to a property when a rule is needed.
- A class method receives the class and is the usual way to offer another constructor.
- Use `cls(...)` in a class method, so that subclasses get their own type.
- A static method receives nothing extra. Often a function in the module is just as good.

### Questions

Question: Why does Python code rarely have get_x and set_x methods?
Answer: A plain attribute can be turned into a property later without changing any code that uses it. So there is no reason to write accessors in advance. I add a property when I need a check or a calculated value.

Question: What is the difference between a class method and a static method?
Answer: A class method receives the class as its first argument, so it can create instances of the right type, also for subclasses. A static method receives nothing and is just a function kept in the class. Alternative constructors are class methods.

Question: Your setter causes a RecursionError. What is wrong?
Answer: The setter assigns to the property itself, for example self.price = value inside the setter of price, and that calls the setter again. The value must be stored under another name, usually self._price.

Question: When is a method better than a property?
Answer: When the work is slow, can fail for outside reasons, takes arguments or changes something. Reading an attribute looks cheap and harmless, so a network call behind it would mislead the reader.

## Inheritance, super and composition
Two classes often share most of their behavior. With **inheritance**, a new class takes everything from an existing one and changes or adds some parts.

```python
class Employee:
    def __init__(self, name, salary):
        self.name = name
        self.salary = salary

    def monthly_pay(self):
        return self.salary // 12

    def describe(self):
        return f"{self.name} gets {self.monthly_pay()}"


class Manager(Employee):
    def __init__(self, name, salary, bonus):
        super().__init__(name, salary)
        self.bonus = bonus

    def monthly_pay(self):
        return super().monthly_pay() + self.bonus


for person in [Employee("Omar", 36000), Manager("Mina", 60000, 500)]:
    print(person.describe())
```

Output:
```text
Omar gets 3000
Mina gets 5500
```

`Manager` is a **subclass** of `Employee`. It does not define `describe`, so it uses the one from the parent. Inside it, `self.monthly_pay()` calls the version of the real object, so the manager's own method runs. Replacing a method of the parent is called **overriding**.

`super()` reaches the parent's version. A subclass with its own `__init__` must call `super().__init__(...)`, because Python does not do it for you. If you forget it, the attributes of the parent do not exist, and you get an `AttributeError` later.

`isinstance(person, Employee)` is true for both objects, and `issubclass(Manager, Employee)` asks about the classes.

### Two parents and the search order

A class may have several parents. Then Python needs one clear order in which it looks for a name. It is the **method resolution order**, or MRO. You can print it.

```python
class Base:
    def save(self):
        print("Base")


class Logged(Base):
    def save(self):
        print("Logged")
        super().save()


class Checked(Base):
    def save(self):
        print("Checked")
        super().save()


class Record(Logged, Checked):
    pass


Record().save()
print([cls.__name__ for cls in Record.__mro__])
```

Output:
```text
Logged
Checked
Base
['Record', 'Logged', 'Checked', 'Base', 'object']
```

Read this slowly. `super()` inside `Logged` did not go to `Base`, although `Base` is its parent. It went to `Checked`, the **next class in the MRO** of the object. The order has two rules: a child comes before its parents, and parents keep the order in which you wrote them. So `Base` runs once and not twice. If the rules contradict each other, Python refuses to create the class with a `TypeError`.

Small classes like `Logged`, which add one ability and call `super()`, are called **mixins**. Two or three are fine. Many of them make it hard to see where a method comes from.

### Has a, not is a

Inheritance says "is a": a manager is an employee. If the sentence sounds wrong, use **composition**: an object keeps another object and uses it.

```python
class EmailSender:
    def send(self, text):
        print("email:", text)


class Order:
    def __init__(self, number, sender):
        self.number = number
        self.sender = sender

    def confirm(self):
        self.sender.send(f"order {self.number} confirmed")


Order(7, EmailSender()).confirm()
```

Output:
```text
email: order 7 confirmed
```

An order is not a sender, it **has** one. You can now give it a sender for text messages, or a fake one in a test, without touching `Order`. Inheritance ties two classes together for ever: every change in the parent can break the children, and all public methods of the parent become part of the child. Prefer composition, and use inheritance for real "is a" relations and where a framework asks for it.

### Abstract base classes

Sometimes a parent only says what its children must provide. An **abstract base class** makes that a rule.

```python
from abc import ABC, abstractmethod


class Storage(ABC):
    @abstractmethod
    def load(self, key): ...

    def load_all(self, keys):
        return [self.load(key) for key in keys]


class MemoryStorage(Storage):
    def __init__(self, data):
        self.data = data

    def load(self, key):
        return self.data[key]


print(MemoryStorage({"a": 1, "b": 2}).load_all(["b", "a"]))
try:
    Storage()
except TypeError:
    print("Storage is abstract")
```

Output:
```text
[2, 1]
Storage is abstract
```

The three dots are a valid empty body. A subclass that does not define every abstract method cannot be created, so the mistake shows at once and not on the first call. The base class can still offer finished methods, like `load_all`.

Most Python code does not need this. If an object has the right method, you can use it, whatever its class. This is called **duck typing**.

### Exercise

Write an abstract class `Shape` with an abstract `area()` and a finished method `is_larger_than(other)`. Add `Rectangle` and `Square`, where a square is created with one side. A square of 4 is larger than a rectangle of 3 by 5.

### Solution

```python
from abc import ABC, abstractmethod


class Shape(ABC):
    @abstractmethod
    def area(self): ...

    def is_larger_than(self, other):
        return self.area() > other.area()


class Rectangle(Shape):
    def __init__(self, width, height):
        self.width, self.height = width, height

    def area(self):
        return self.width * self.height


class Square(Rectangle):
    def __init__(self, side):
        super().__init__(side, side)


print(Square(4).is_larger_than(Rectangle(3, 5)))
```

Output:
```text
True
```

This works while shapes never change. If `width` could be set alone, a square would stop being square. Then "a square is a rectangle" is no longer true for the code, and the two classes should be separate.

### Key points

- A subclass takes over all methods and can override them. `super()` reaches the next version.
- Call `super().__init__` in a subclass that has its own `__init__`.
- `super()` follows the MRO of the object, which is not always the direct parent.
- Prefer composition ("has a") unless the relation is truly "is a".
- An abstract base class cannot be created until all abstract methods are defined.

### Questions

Question: What does super() really do?
Answer: It gives access to the next class in the method resolution order of the current object, after the class where it is used. With one parent that is the parent. With several parents it can be a sibling, which lets each class run once in a chain.

Question: What is the method resolution order?
Answer: It is the list of classes that Python searches for an attribute, from the class itself up to object. A child comes before its parents, and parents keep the order from the class line. I can see it with Class.__mro__.

Question: When do you prefer composition over inheritance?
Answer: When one thing uses or has another and is not a special kind of it. Composition lets me swap the part, for example a fake sender in tests, and it does not expose the whole interface of the part. Inheritance fits a real "is a" relation with shared behavior.

Question: What do you gain from an abstract base class compared with duck typing?
Answer: The class documents which methods are needed, and Python refuses to create a subclass object that lacks one, so the error comes early. It can also share finished methods. Duck typing needs less code and fits small programs.

## Special methods, equality and hashing
How does `len(basket)` know what to do with an object of your own class? Python calls `basket.__len__()`. Such methods, with two underscores on each side, are **special methods**. They connect your classes to the syntax of the language. You define them, and Python calls them.

```python
class Basket:
    def __init__(self, items):
        self._items = list(items)

    def __len__(self):
        return len(self._items)

    def __getitem__(self, position):
        return self._items[position]

    def __contains__(self, item):
        return item in self._items

    def __add__(self, other):
        if not isinstance(other, Basket):
            return NotImplemented
        return Basket(self._items + other._items)

    def __repr__(self):
        return f"Basket({self._items!r})"


both = Basket(["tea"]) + Basket(["milk", "rice"])
print(len(both), both[0], "rice" in both)
print(both, [item.upper() for item in both])
print(bool(Basket([])))
```

Output:
```text
3 tea True
Basket(['tea', 'milk', 'rice']) ['TEA', 'MILK', 'RICE']
False
```

The basket has no method for loops, but the comprehension works, because `for` can fall back on `__getitem__` with 0, 1, 2 and so on. It also counts as false when empty, because `bool` falls back on `__len__`.

`NotImplemented` is a special value, not an error. It tells Python "I cannot add this". Python then asks the other object with `__radd__`, and raises a `TypeError` if that fails too.

| You write | Python calls |
|---|---|
| `str(a)`, `print(a)` | `__str__`, or else `__repr__` |
| `repr(a)` | `__repr__` |
| `a == b`, `a < b` | `__eq__`, `__lt__` |
| `a + b`, `a * b` | `__add__`, `__mul__` |
| `len(a)`, `x in a` | `__len__`, `__contains__` |
| `a[k]`, `a[k] = v` | `__getitem__`, `__setitem__` |
| `for x in a` | `__iter__` |
| `a(x)` | `__call__` |
| `with a:` | `__enter__`, `__exit__` |
| `hash(a)` | `__hash__` |

Use them where the meaning is obvious. Adding two amounts of money is clear. Adding two users is a puzzle.

### Equality

Without `__eq__`, two objects are equal only when they are the same object. Usually you want to compare values.

```python
class Money:
    def __init__(self, amount, currency):
        self.amount = amount
        self.currency = currency

    def __eq__(self, other):
        if not isinstance(other, Money):
            return NotImplemented
        return (self.amount, self.currency) == (other.amount, other.currency)

    def __hash__(self):
        return hash((self.amount, self.currency))

    def __lt__(self, other):
        if self.currency != other.currency:
            raise ValueError("different currencies")
        return self.amount < other.amount


print(Money(5, "EUR") == Money(5, "EUR"), Money(5, "EUR") == 5)
print(len({Money(5, "EUR"), Money(5, "EUR")}))
print(max(Money(5, "EUR"), Money(9, "EUR")).amount)
```

Output:
```text
True False
1
9
```

`!=` is the opposite of `==` without extra work. Sorting needs only `__lt__`. For the other comparisons, `functools.total_ordering` creates them from `__eq__` and `__lt__`.

### The rule for hashes

A set or dict finds an object in two steps. The hash says where to look, and `==` confirms that it is the right one. So there is one rule: **objects that are equal must have the same hash**. If not, a set could hold two equal objects, or fail to find one that is there.

The other direction is not needed. Two different objects may have the same hash. It only costs one more comparison.

When a class defines `__eq__` without `__hash__`, Python sets the hash to `None`, and its objects cannot go into a set. This protects you. To allow it, build the hash from the same fields that `__eq__` compares, as above, and never change these fields afterwards.

```python
class Tag:
    def __init__(self, name):
        self.name = name

    def __eq__(self, other):
        return isinstance(other, Tag) and self.name == other.name

    def __hash__(self):
        return hash(self.name)


tag = Tag("new")
tags = {tag}
tag.name = "old"
print(tag in tags, len(tags))
```

Output:
```text
False 1
```

The object is in the set, but Python looks in the place for "old" and it is stored in the place for "new". Nobody can find it or remove it by value. So only objects that do not change should have a hash by value.

### Exercise

Write a class `Version` that is created from a text such as `"1.10.2"`. Two versions with the same numbers are equal, versions can be sorted, and they can be in a set. `1.9.0` is smaller than `1.10.0`.

### Solution

```python
from functools import total_ordering


@total_ordering
class Version:
    def __init__(self, text):
        self._parts = tuple(int(part) for part in text.split("."))

    def __eq__(self, other):
        if not isinstance(other, Version):
            return NotImplemented
        return self._parts == other._parts

    def __lt__(self, other):
        if not isinstance(other, Version):
            return NotImplemented
        return self._parts < other._parts

    def __hash__(self):
        return hash(self._parts)

    def __repr__(self):
        return ".".join(map(str, self._parts))


versions = [Version("1.10.0"), Version("1.9.0"), Version("1.10.0")]
print(sorted(versions), len(set(versions)))
print(Version("2.0") >= Version("1.9.9"))
```

Output:
```text
[1.9.0, 1.10.0, 1.10.0] 2
True
```

The tuple of ints does the real work. As text, "1.10.0" would be smaller than "1.9.0".

### Key points

- Special methods connect a class to operators and built-in functions. You define them, and Python calls them.
- Return `NotImplemented` for types you do not know, so that Python can ask the other object.
- Equal objects must have equal hashes. Different objects may share a hash.
- Defining `__eq__` alone makes objects unhashable.
- Never change a field that is part of the hash while the object is in a set or dict.

### Questions

Question: What is the difference between __str__ and __repr__?
Answer: __repr__ is for developers and should be exact, if possible like the code that creates the object. It is shown in lists, debuggers and error messages. __str__ is for users, and print and str use it. If __str__ is missing, __repr__ is used, so I write __repr__ first.

Question: Why must objects that are equal have the same hash?
Answer: A dict or set uses the hash to choose where to look and only then compares with ==. If equal objects had different hashes, the lookup would search in the wrong place, and the set could keep duplicates.

Question: You define __eq__ and suddenly your objects cannot be put in a set. Why?
Answer: Python sets __hash__ to None for a class that defines __eq__ without __hash__, because the default hash by identity would break the rule. I add a __hash__ built from the same fields, if these fields never change.

Question: When should a special method return NotImplemented?
Answer: When it does not know the type of the other operand. Python then tries the reflected method of the other object and raises a TypeError if that fails as well. For == it falls back to comparing identity.

## Dataclasses and enums
Many classes only hold a few values. Writing `__init__`, `__repr__` and `__eq__` by hand for each is boring, and it is easy to forget a field. A **dataclass** writes them for you from a list of fields.

```python
from dataclasses import dataclass, field


@dataclass
class Order:
    number: int
    customer: str
    items: list[str] = field(default_factory=list)
    paid: bool = False

    def add(self, item):
        self.items.append(item)


order = Order(7, "Mina")
order.add("lamp")
print(order)
print(order == Order(7, "Mina", ["lamp"]))
```

Output:
```text
Order(number=7, customer='Mina', items=['lamp'], paid=False)
True
```

`number: int` is a **type annotation**. It names a field and says what it should hold. The decorator `@dataclass` reads these lines and adds the methods. It is still a normal class, so you can write your own methods in it.

Python does not check the types when the program runs. `Order("seven", None)` works without a complaint. Annotations help readers, editors and type checkers, which have their own chapter.

### Default values

A list as a default would be shared by all objects, the same trap as with functions. Dataclasses refuse it with a `ValueError`. `field(default_factory=list)` calls `list()` for every new object instead. Fields with a default come after those without one, unless you use `kw_only=True`, which makes all fields keyword only.

### Options that matter

- `@dataclass(frozen=True)` makes the fields read-only and adds a hash, so that objects can be dict keys. Use it for values such as a point or a date range.
- `order=True` adds `<`, `>` and so on, comparing the fields from top to bottom.
- `slots=True` stores the fields without a dict for each object. It saves memory and turns a misspelled attribute into an error.

To make a changed copy of a frozen object, use `replace`. To check or complete the values, write `__post_init__`, which runs at the end of the generated `__init__`.

```python
from dataclasses import asdict, dataclass, replace


@dataclass(frozen=True, slots=True)
class Trip:
    start: int
    end: int

    def __post_init__(self):
        if self.end < self.start:
            raise ValueError("end is before start")

    @property
    def length(self):
        return self.end - self.start


trip = Trip(3, 9)
later = replace(trip, end=12)
print(trip.length, later.length, asdict(later))
print({trip: "short"}[Trip(3, 9)])
try:
    trip.end = 4
except AttributeError as error:
    print(type(error).__name__)
```

Output:
```text
6 9 {'start': 3, 'end': 12}
short
FrozenInstanceError
```

`replace` goes through `__init__` again, so the check also runs for the copy.

### Which one for a record?

| Choice | Good for |
|---|---|
| dict | data with keys that are not known in advance |
| named tuple | a small fixed record that should also work as a tuple |
| dataclass | the normal choice for a record with known fields |
| frozen dataclass | a value that never changes and can be a key |
| class by hand | when behavior matters more than the data |

If data comes from outside and must be checked and converted, libraries such as Pydantic build on the same idea and validate the types.

### Enums

A status that is stored as text invites mistakes. `"shiped"` is a valid string, and the comparison is just never true. An **enum** is a type with a fixed set of named values.

```python
from enum import Enum


class Status(Enum):
    NEW = "new"
    PAID = "paid"
    SHIPPED = "shipped"


status = Status("paid")
print(status, status.name, status.value)
print(status is Status.PAID, status == "paid")
print([item.name for item in Status])
try:
    Status("shiped")
except ValueError as error:
    print(error)
```

Output:
```text
Status.PAID PAID paid
True False
['NEW', 'PAID', 'SHIPPED']
'shiped' is not a valid Status
```

`Status("paid")` finds a member by its value, which is what you need when you read from a file or a database. A misspelled member, `Status.SHIPED`, raises an `AttributeError` at once. A normal enum member is not equal to its value. If you want it to behave like a string, for example in JSON, use `StrEnum`, available since Python 3.11. `auto()` gives values automatically when you do not care about them.

### Exercise

Model a task list. `Priority` is an enum with LOW = 1, NORMAL = 2 and HIGH = 3. `Task` is a dataclass with a title, a priority that is NORMAL by default, and a list of tags. Create three tasks and print the titles from the highest priority to the lowest.

### Solution

```python
from dataclasses import dataclass, field
from enum import Enum


class Priority(Enum):
    LOW = 1
    NORMAL = 2
    HIGH = 3


@dataclass
class Task:
    title: str
    priority: Priority = Priority.NORMAL
    tags: list[str] = field(default_factory=list)


tasks = [
    Task("water plants", Priority.LOW),
    Task("pay rent", Priority.HIGH, ["money"]),
    Task("buy tea"),
]
tasks.sort(key=lambda task: task.priority.value, reverse=True)
print([task.title for task in tasks])
```

Output:
```text
['pay rent', 'buy tea', 'water plants']
```

Members of a normal `Enum` cannot be compared with `<`, so the key uses their values. `IntEnum` would allow the comparison.

### Key points

- `@dataclass` creates `__init__`, `__repr__` and `__eq__` from the annotated fields.
- Use `field(default_factory=list)` for a mutable default.
- `frozen=True` gives a value that can be a dict key, and `replace` makes a changed copy.
- Annotations are not checked at run time. Use `__post_init__` for real checks.
- An enum replaces loose strings with a fixed set of names, and a wrong name fails at once.

### Questions

Question: What does @dataclass give you, and what does it not give you?
Answer: It writes __init__, __repr__ and __eq__ from the fields, and with options also ordering, a hash and slots. It does not check the types of the values at run time. For checks I write __post_init__ or use a validation library.

Question: Why does a dataclass field need default_factory for a list?
Answer: A plain default would be one list shared by all objects, so dataclass raises a ValueError for it. default_factory is a function that is called for every new object, so each one gets its own list.

Question: When do you use a frozen dataclass?
Answer: For values that should never change after creation, such as coordinates, money or settings. Frozen objects are safe to share, and with the default eq they get a hash from their fields, so they work as dict keys. To change one I create a new object with replace.

Question: Why is an enum better than string constants for a status?
Answer: The set of valid values is defined in one place. A wrong member name raises an error at once, and Status(value) refuses unknown text from outside. A misspelled string just compares as not equal, and the bug stays silent.
