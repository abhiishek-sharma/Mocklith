---
title: Type hints and pattern matching
level: intermediate
---

## Type hints in daily code
You open a function from last year: `def send(user, items, when)`. Is `user` an object, a number or a name? Is `when` a date or a text? You must read all callers to find out. **Type hints** write the answer into the code.

```python
from datetime import date


def send(user_id: int, items: list[str], when: date | None = None) -> bool:
    return bool(items)
```

After each parameter, a colon and a type. After `->`, the type of the result. `date | None` means "a date or `None`".

### Python does not check them

This is the first thing to know. Hints are stored with the function, and the interpreter does nothing else with them.

```python
def double(n: int) -> int:
    return n * 2


print(double("ha"))
print(double.__annotations__["n"].__name__)
```

Output:
```text
haha
int
```

The text went through without a complaint. The check is done by another program, a **type checker** such as mypy or pyright, before the code runs. Editors run one in the background and use it to complete names and to mark mistakes while you type. Some libraries do read the hints at run time: dataclasses find their fields this way, and web frameworks use them to validate requests.

### What to write

| Hint | Meaning |
|---|---|
| `int`, `str`, `bool`, `float`, `bytes` | the basic types |
| `list[int]`, `set[str]` | a collection of one type |
| `dict[str, int]` | keys are str, values are int |
| `tuple[int, str]` | exactly two items, an int and a str |
| `tuple[int, ...]` | any number of ints |
| `int \| str` | one or the other |
| `str \| None` | a str, or None |
| `Callable[[int, str], bool]` | a function that takes these and returns bool |
| `Any` | anything, and the checker stops checking |
| `object` | anything, but you may use only what all objects have |

For parameters, ask for as little as you need. `Iterable[str]` from `collections.abc` accepts lists, sets, generators and more. `Sequence` also has a length and positions. For results, be exact and return `list[str]`.

In older code you will see `Optional[str]`, `Union[int, str]` and `List[int]` from the module `typing`. They mean the same as the short forms. `Optional[str]` does not say that the argument may be left out. It says that the value may be `None`.

You do not have to annotate each local name. The checker works out that `total = 0` is an int. Annotate a name when it starts empty: `names: list[str] = []`.

### Narrowing

If a value can be `None`, the checker does not let you use it before you have dealt with that case. This is where hints find real bugs.

```python
def find_email(users: dict[int, str], user_id: int) -> str | None:
    return users.get(user_id)


def domain(users: dict[int, str], user_id: int) -> str:
    email = find_email(users, user_id)
    if email is None:
        return "unknown"
    return email.split("@")[1]


print(domain({1: "mina@example.com"}, 1), domain({}, 1))
```

Output:
```text
example.com unknown
```

After the `if`, the checker knows that `email` is a `str`. This is called **narrowing**. `isinstance(x, int)` narrows as well. Without the test, mypy would report that `None` has no attribute `split`. At run time, that would have been an `AttributeError` for a user who does not exist, found by a customer.

### Bringing hints into a project

Start with public functions and with data types. Run the checker in the same place as the tests, so that nobody can forget it. A command such as `mypy src` prints each problem with file and line. Make the rules strict for new files, and loosen them for old ones. If you must silence one line, `# type: ignore[code]` with the exact code is better than a bare one.

Hints do not replace tests. They show that the pieces fit together, not that the answer is right.

If a hint names a class that is defined further down in the file, put it in quotes, as in `"Node"`, or put `from __future__ import annotations` at the top. Since Python 3.14 this is not needed, because annotations are worked out only when somebody asks for them.

### Exercise

Add hints to this function so that a checker can find the bug, and then fix the bug: `def cheapest(prices): return min(prices, key=prices.get) if prices else None` together with a caller that prints `cheapest(stock).upper()`. `prices` connects names to whole numbers.

### Solution

```python
def cheapest(prices: dict[str, int]) -> str | None:
    if not prices:
        return None
    return min(prices, key=lambda name: prices[name])


stock: dict[str, int] = {}
name = cheapest(stock)
print(name.upper() if name is not None else "no products")
```

Output:
```text
no products
```

The return type `str | None` forces the caller to think about an empty dict. With the plain version, the program worked in every test that had products.

### Key points

- Hints are for people, editors and type checkers. The interpreter does not enforce them.
- `X | None` means that the value may be None, and the checker makes you handle it.
- Accept wide types such as `Iterable[str]`, and return exact types such as `list[str]`.
- Run mypy or pyright together with the tests.

### Questions

Question: Does Python raise an error when an argument does not match its type hint?
Answer: No. The interpreter stores the hints and ignores them during calls. A type checker finds the mismatch before the program runs. Only libraries that read the hints, such as validation libraries, check at run time.

Question: What does Optional[str] mean?
Answer: It means str or None, the same as str | None. It does not mean that the argument can be left out; that needs a default value.

Question: Why annotate a parameter as Iterable[str] and not as list[str]?
Answer: If the function only loops over the values, it works with any iterable, so callers can pass a set, a tuple or a generator. The hint should ask only for what the function needs. For return values I prefer the exact type.

Question: What is the difference between Any and object?
Answer: With Any the checker accepts every operation, so checking is switched off for that value. With object it accepts any value but allows only what every object has, so I must narrow the type with isinstance before I use it.

## Protocols, generics and typed dicts
The basic hints cover most code. This lesson adds the tools that you need for flexible code: hints for "anything that has this method", for "the same type goes in and comes out", and for dicts with known keys.

### Protocols

Python code often works with any object that has the right methods. How do you write that as a hint? A **protocol** lists the methods, and any class that has them fits, without inheriting from it.

```python
from typing import Protocol


class Sender(Protocol):
    def send(self, text: str) -> None: ...


class Email:
    def send(self, text: str) -> None:
        print("email:", text)


class FakeSender:
    def __init__(self) -> None:
        self.sent: list[str] = []

    def send(self, text: str) -> None:
        self.sent.append(text)


def remind(sender: Sender, name: str) -> None:
    sender.send(f"Hello {name}, your book is due.")


remind(Email(), "Mina")
fake = FakeSender()
remind(fake, "Omar")
print(fake.sent)
```

Output:
```text
email: Hello Mina, your book is due.
['Hello Omar, your book is due.']
```

Neither class mentions `Sender`. The checker compares the methods and their types. This is duck typing that is checked in advance, and its name is **structural typing**.

Compare it with an abstract base class. An ABC works by name: a class must inherit from it. That is good when you own all the classes and want to share code. A protocol is good when the classes come from somewhere else, or when they should not know about each other. Keep protocols small, with one or two methods, and define them next to the code that **uses** them.

`isinstance` does not work with a protocol unless you add `@runtime_checkable`, and then it looks only for the names of the methods, not for their types.

### Generics

A function returns the first item of a list. Its result has the type of the items, whatever that is. With `Any`, the checker would forget the type. A **type variable** keeps the connection.

```python
from collections.abc import Iterable


def first[T](items: Iterable[T], default: T) -> T:
    for item in items:
        return item
    return default


class Stack[T]:
    def __init__(self) -> None:
        self._items: list[T] = []

    def push(self, item: T) -> None:
        self._items.append(item)

    def pop(self) -> T:
        return self._items.pop()


names: Stack[str] = Stack()
names.push("Mina")
print(names.pop().upper(), first([], 0))
```

Output:
```text
MINA 0
```

`[T]` after the name says: there is a type, call it `T`. If `items` holds strings, `T` is `str`, and the result is a `str`. The checker allows `names.pop().upper()` and would refuse `names.push(5)`. This syntax exists since Python 3.12. Before that you write `T = TypeVar("T")` and, for the class, `class Stack(Generic[T])`. You will still see it in many projects.

You can limit a type variable: `[T: Shape]` accepts only `Shape` and its subclasses, and `[T: (int, str)]` accepts exactly these two.

A long hint can get a name: `type Prices = dict[str, list[int]]`, also since 3.12.

### Why list[Dog] is not a list[Animal]

This question surprises many people. A `Dog` is an `Animal`, but a `list[Dog]` cannot be passed where a `list[Animal]` is expected. The function could append a cat to your list of dogs. For types that can only be read, such as `Sequence[Animal]`, it is allowed. So prefer `Sequence` and `Iterable` for parameters. The technical word is that `list` is **invariant** and `Sequence` is **covariant**.

### Dicts with known keys, and fixed values

```python
from typing import Literal, NotRequired, TypedDict


class Movie(TypedDict):
    title: str
    year: int
    rating: NotRequired[float]


Order = Literal["title", "year"]


def sort_movies(movies: list[Movie], by: Order) -> list[str]:
    return [movie["title"] for movie in sorted(movies, key=lambda m: m[by])]


movies: list[Movie] = [
    {"title": "Rain", "year": 2019},
    {"title": "Dust", "year": 2022, "rating": 7.5},
]
print(sort_movies(movies, "title"), type(movies[0]).__name__)
```

Output:
```text
['Dust', 'Rain'] dict
```

A `TypedDict` describes a dict, for example JSON from a web service. At run time it is a plain dict, and nothing is checked. `Literal` allows only the listed values, so the checker reports `sort_movies(movies, "yaer")`. For data that lives inside your program, a dataclass is usually the better choice.

`cast(str, value)` tells the checker "believe me". It does nothing at run time, so if you are wrong, the bug is back.

### Exercise

Write a generic function `group_by(items, key)`. It takes any iterable and a function, and returns a dict from each key to a list of the items. Give it complete hints. `group_by(["tea", "milk", "jam"], len)` returns `{3: ["tea", "jam"], 4: ["milk"]}`.

### Solution

```python
from collections.abc import Callable, Hashable, Iterable


def group_by[T, K: Hashable](
    items: Iterable[T], key: Callable[[T], K]
) -> dict[K, list[T]]:
    groups: dict[K, list[T]] = {}
    for item in items:
        groups.setdefault(key(item), []).append(item)
    return groups


print(group_by(["tea", "milk", "jam"], len))
```

Output:
```text
{3: ['tea', 'jam'], 4: ['milk']}
```

Two type variables are needed, one for the items and one for the keys. `K: Hashable` says that the key must be usable in a dict.

### Key points

- A protocol describes methods, and any class that has them fits without inheriting.
- An ABC checks by inheritance and can share code. A protocol checks by structure.
- A type variable connects the types of the arguments with the type of the result.
- `list[Dog]` is not a `list[Animal]`. Use `Sequence` or `Iterable` for parameters that you only read.
- `TypedDict` and `Literal` describe dicts and fixed values, for the checker only.

### Questions

Question: What is the difference between a Protocol and an abstract base class?
Answer: With a protocol, a class fits if it has the right methods, and it does not need to know about the protocol. With an abstract base class, it must inherit, and Python refuses to create an object that lacks an abstract method. I use protocols for loose connections and ABCs to share code in one family.

Question: What problem do generics solve?
Answer: They keep the relation between types. A function first[T](items: list[T]) -> T returns the type that is in the list. With Any the result would lose its type, and the checker could not find mistakes after the call.

Question: Why does a type checker refuse a list[Dog] for a parameter of type list[Animal]?
Answer: The function could add another animal to the list, and then the caller's list of dogs would contain something that is not a dog. A list can be written, so it is invariant. If the function only reads, the parameter should be Sequence[Animal], which accepts a list of dogs.

Question: When do you use TypedDict and when a dataclass?
Answer: TypedDict describes data that is and stays a dict, such as a JSON message at the edge of the program. A dataclass creates a real type with attributes, methods and defaults, so I use it for data inside the program.

## Structural pattern matching with match
A program receives messages of different shapes: a list with a command and its values, or dicts with different keys. With `if`, you test the type, the length and the keys, and then you take the parts out. `match`, available since Python 3.10, does the test and the unpacking in one step.

```python
def run(command):
    match command.split():
        case ["go", direction]:
            return f"walking {direction}"
        case ["take", *items] if items:
            return f"taking {' and '.join(items)}"
        case ["stop" | "quit"]:
            return "bye"
        case _:
            return "I do not understand"


for text in ["go north", "take key lamp", "quit", "take", "go"]:
    print(run(text))
```

Output:
```text
walking north
taking key and lamp
bye
I do not understand
I do not understand
```

The value after `match` is compared with each `case` from top to bottom. The first one that fits runs, and then the statement ends. There is no falling through to the next case, and no `break` is needed. If nothing fits, nothing happens.

### Reading the patterns

| Pattern | Fits |
|---|---|
| `"go"`, `42`, `None` | exactly this value |
| `name` | anything, and gives it this name |
| `_` | anything, without a name |
| `"a" \| "b"` | one of several patterns |
| `[x, y]`, `(x, y)` | a list or tuple with exactly two items |
| `[first, *rest]` | at least one item |
| `{"id": x}` | a dict that has this key, other keys are allowed |
| `int()`, `str(x)` | a value of this type |
| `Point(x=0, y=y)` | an object of this class with these attributes |
| `pattern as name` | the pattern, and gives the whole a name |

An `if` after a pattern is a **guard**. The pattern must fit and the condition must be true. In the example, `take` alone fits `["take", *items]` with an empty list, and the guard refuses it.

Lists and tuples fit the same sequence patterns, but a string never does, so `"ab"` does not match `[a, b]`.

### Matching data from outside

Patterns can be nested, and here `match` is stronger than anything you can do with `if` in the same space.

```python
def describe(event):
    match event:
        case {"type": "order", "items": [], **rest}:
            return "empty order"
        case {"type": "order", "customer": {"name": str(name)}, "items": items}:
            return f"{name} ordered {len(items)} items"
        case {"type": "payment", "amount": int(amount) | float(amount)}:
            return f"paid {amount}"
        case {"type": str(kind)}:
            return f"unknown type {kind}"
        case _:
            return "not an event"


events = [
    {"type": "order", "customer": {"name": "Mina"}, "items": ["a", "b"], "id": 1},
    {"type": "order", "items": []},
    {"type": "payment", "amount": 12.5},
    {"type": "payment", "amount": "12"},
    ["order"],
]
for event in events:
    print(describe(event))
```

Output:
```text
Mina ordered 2 items
empty order
paid 12.5
unknown type payment
not an event
```

A dict pattern ignores extra keys, so the `"id"` in the first event does no harm. `str(name)` tests the type and binds the name in one step. The payment with a text amount does not fit the third case, so it falls to the fourth. The program never touches a key that is missing.

### Matching classes

Dataclasses fit well, because their fields can be matched by position. This style is good for a small family of types.

```python
from dataclasses import dataclass


@dataclass
class Circle:
    radius: int


@dataclass
class Box:
    width: int
    height: int


def area(shape):
    match shape:
        case Circle(radius):
            return 3 * radius**2
        case Box(width, height) if width == height:
            return f"square {width * height}"
        case Box(width=w, height=h):
            return w * h
        case _:
            raise TypeError(f"no area for {shape!r}")


print(area(Circle(2)), area(Box(3, 3)), area(Box(2, 5)))
```

Output:
```text
12 square 9 10
```

### The trap with names

A simple name in a pattern does not compare. It **captures**. Look at this:

```python
NOT_FOUND = 404

match 200:
    case NOT_FOUND:
        print("matched", NOT_FOUND)
```

Output:
```text
matched 200
```

The case fits everything, and it even changed `NOT_FOUND` to 200. To compare with a constant, the name must have a dot, such as `Status.NOT_FOUND` from an enum or `settings.NOT_FOUND` from a module. If a capture case stands before other cases, Python refuses the code with a `SyntaxError`, because the later ones could never run.

### When to use it

`match` is right when the **shape** of the data decides what to do. For a choice between a few plain values, a dict or `if` is just as clear. If a family of classes keeps growing, a method in each class is better, because a new class then brings its own behavior.

### Exercise

Write `total(node)` for small calculations stored as tuples: a number, `("add", a, b)` or `("mul", a, b)`, where `a` and `b` can again be such nodes. `total(("add", 2, ("mul", 3, 4)))` is 14. Raise a `ValueError` for anything else.

### Solution

```python
def total(node):
    match node:
        case int() | float():
            return node
        case ("add", left, right):
            return total(left) + total(right)
        case ("mul", left, right):
            return total(left) * total(right)
        case _:
            raise ValueError(f"bad node: {node!r}")


print(total(("add", 2, ("mul", 3, 4))))
try:
    total(("div", 1, 2))
except ValueError as error:
    print(error)
```

Output:
```text
14
bad node: ('div', 1, 2)
```

The function follows the shape of the data: one case for each kind of node, and recursion for the parts.

### Key points

- `match` tests the shape of a value and unpacks it in the same step. The first case that fits runs.
- A dict pattern allows extra keys. A list pattern needs the exact length, unless it has a star.
- A plain name captures anything. To compare with a constant, use a dotted name or a literal.
- `case _:` handles everything else. Without it, an unknown value passes silently.

### Questions

Question: How is match different from switch in C or Java?
Answer: match compares structure and not only values. It can check types, lengths and keys, and it takes the parts out into names. There is no fall through, and the cases are tried from top to bottom.

Question: What does case NOT_FOUND: do if NOT_FOUND is a constant?
Answer: It does not compare. A plain name is a capture pattern, so it fits every value and assigns it to the name. I must use a dotted name such as Status.NOT_FOUND, or write the literal.

Question: Does the pattern {"type": "order"} fit a dict with more keys?
Answer: Yes. A mapping pattern checks only the keys that it names. If I need the others, I collect them with **rest, and I can add a guard that rest is empty. A sequence pattern is different: it must fit the full length.

Question: When would you not use match?
Answer: For a few simple values, where if or a dict lookup is shorter, and for a set of classes that will grow, where a method on each class avoids editing one big match statement each time.
