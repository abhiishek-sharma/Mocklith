---
title: Patterns for creating objects
level: intermediate
---

## Factories: simple, method and abstract
A **design pattern** is a named answer to a design problem that comes up again and again. The classic list has 23 patterns in three groups: patterns for creating objects, for building structures, and for behavior. The names help teams to talk: "put a decorator around it" is a whole explanation. Learn for each pattern the problem, not only the drawing. A pattern without its problem only adds classes.

This chapter is about creation. Why is `new Something()` a problem at all? Because it names a concrete class. If the choice of the class depends on a setting, a file type or a country, this choice should not be repeated all over the program.

### The simple factory

Put the choice into one function. This is not one of the 23, but it is the form that you will use most.

```python
class CsvReader:
    def read(self, text):
        return [line.split(",") for line in text.splitlines()]


class TabReader:
    def read(self, text):
        return [line.split("\t") for line in text.splitlines()]


READERS = {".csv": CsvReader, ".tsv": TabReader}


def reader_for(name):
    for ending, reader in READERS.items():
        if name.endswith(ending):
            return reader()
    raise ValueError(f"no reader for {name}")


print(reader_for("sales.csv").read("tea,3\nmilk,2"))
print(type(reader_for("sales.tsv")).__name__)
```

Output:
```text
[['tea', '3'], ['milk', '2']]
TabReader
```

The caller gets something with `read` and does not know which class it is. A new format is one class and one line in the table.

### Static factory methods

A constructor has two weaknesses: it has no name of its own, and it always makes a new object. A **static factory method** has a name and may return an existing object. `Duration.ofMinutes(5)` says more than `new Duration(5)`. In Python this is a `classmethod`, for example `Color.from_hex("#ff0000")`. Use it when an object can be made from several kinds of input.

### Factory method

In the pattern called **factory method**, a base class contains a finished process, and one step of it, creating an object, is left to subclasses.

```java
interface Document { String render(String title); }

abstract class Publisher {
    protected abstract Document createDocument();

    String publish(String title) {
        Document document = createDocument();
        return "saved " + document.render(title);
    }
}

class WebPublisher extends Publisher {
    @Override protected Document createDocument() {
        return title -> "<h1>" + title + "</h1>";
    }
}

class TextPublisher extends Publisher {
    @Override protected Document createDocument() {
        return title -> title.toUpperCase();
    }
}

public class Main {
    public static void main(String[] args) {
        for (Publisher publisher : new Publisher[] {
                new WebPublisher(), new TextPublisher()}) {
            System.out.println(publisher.publish("Spring sale"));
        }
    }
}
```

Output:
```text
saved <h1>Spring sale</h1>
saved SPRING SALE
```

`publish` is written once and works with every document. This is useful in frameworks, where users extend a base class. In your own code, passing a function that creates the object is often lighter: `Publisher(create_document)`.

### Abstract factory

Sometimes several objects must fit together. A user interface in dark style needs dark buttons **and** dark fields. An **abstract factory** is an object that creates a whole family. Choose the factory once, and nobody can mix a dark button with a light field.

```python
class LightTheme:
    def button(self, text):
        return f"[{text}]"

    def field(self, name):
        return f"{name}: ____"


class DarkTheme:
    def button(self, text):
        return f"<{text}>"

    def field(self, name):
        return f"{name}: ####"


def login_page(theme):
    return " ".join([theme.field("name"), theme.field("code"), theme.button("Go")])


print(login_page(LightTheme()))
print(login_page(DarkTheme()))
```

Output:
```text
name: ____ code: ____ [Go]
name: #### code: #### <Go>
```

A new family is easy: one more class. A new product, such as a menu, is hard, because every factory must get a new method. Another common use is a set of stores for one kind of database: the factory gives an order store and a user store that belong together. For tests there is a factory that gives stores in memory.

### Which one?

| Form | Problem that it solves |
|---|---|
| Constructor | you know the class, creation is simple |
| Static factory method | a clear name, or an existing object may be returned |
| Simple factory | the class depends on a value |
| Factory method | a fixed process, subclasses choose what is created |
| Abstract factory | several objects must come from one family |

> Do not hide each `new` behind a factory. If there is one class and no choice, a factory is only a longer way to write a constructor.

### Exercise

A game creates enemies for a level: in the ice world wolves and ice towers, in the desert snakes and sand towers. Which pattern fits? Write a small version with a function `wave(world)` that returns two enemies and one tower.

### Solution

An abstract factory, because enemies and towers must come from the same world.

```python
class Ice:
    def enemy(self):
        return "wolf"

    def tower(self):
        return "ice tower"


class Desert:
    def enemy(self):
        return "snake"

    def tower(self):
        return "sand tower"


def wave(world):
    return [world.enemy(), world.enemy(), world.tower()]


print(wave(Ice()))
print(wave(Desert()))
```

Output:
```text
['wolf', 'wolf', 'ice tower']
['snake', 'snake', 'sand tower']
```

`wave` can never put a snake on ice. A third world is one new class.

### Key points

- A factory puts the choice of a concrete class into one place.
- Static factory methods have names and need not return a new object.
- Factory method: subclasses decide which object a fixed process creates.
- Abstract factory: one object creates a family that fits together.
- Without a choice, use the constructor.

### Questions

Question: What is the difference between factory method and abstract factory?
Answer: A factory method is one overridable step inside a class that creates one product, and subclasses choose it. An abstract factory is an object with several creating methods for a family of products that must fit together. The second often uses the first inside.

Question: What are the advantages of a static factory method over a constructor?
Answer: It has a name that explains the input, it can return a cached or existing object, and it can return a subtype. A constructor always creates a new object of exactly its class.

Question: When does an abstract factory become a burden?
Answer: When new kinds of products are added often, because each concrete factory must then get a new method. It is good for a stable set of products with a growing number of families.

Question: What is a design pattern, and what is it not?
Answer: It is a named, proven way to solve a frequent design problem, with known advantages and costs. It is not finished code to copy, and not a goal. If the problem is not there, the pattern only adds complexity.

## Builder and prototype: complex objects step by step
Some objects need many values, and most are optional. A constructor with ten parameters is hard to read: what does `new Pizza(30, true, false, false, true, null, 2)` mean? If you write one constructor for each combination, you get a dozen of them. The **builder** pattern collects the values step by step with named calls and creates the object at the end.

### A builder in Java

```java
import java.util.ArrayList;
import java.util.List;

final class Mail {
    private final String to;
    private final String subject;
    private final List<String> copies;

    private Mail(Builder builder) {
        to = builder.to;
        subject = builder.subject;
        copies = List.copyOf(builder.copies);
    }

    static Builder to(String address) { return new Builder(address); }

    @Override public String toString() {
        return to + " | " + subject + " | " + copies;
    }

    static final class Builder {
        private final String to;
        private String subject = "(none)";
        private final List<String> copies = new ArrayList<>();

        private Builder(String to) { this.to = to; }
        Builder subject(String text) { subject = text; return this; }
        Builder copy(String address) { copies.add(address); return this; }

        Mail build() {
            if (!to.contains("@")) throw new IllegalStateException("bad address");
            return new Mail(this);
        }
    }
}

public class Main {
    public static void main(String[] args) {
        Mail mail = Mail.to("a@example.com").subject("Hi")
                .copy("b@example.com").build();
        System.out.println(mail);
        System.out.println(Mail.to("c@example.com").build());
    }
}
```

Output:
```text
a@example.com | Hi | [b@example.com]
c@example.com | (none) | []
```

Each step returns `this`, the builder, so calls can be connected. This style is called a **fluent interface**. The required value `to` is a parameter at the start, so nobody can forget it. The check runs in `build`, when all values are known. The finished `Mail` never changes: its fields are final, and the list is copied.

### In Python

Python has named parameters with default values, and they remove most reasons for a builder: `Mail(to="a@example.com", subject="Hi")`. A dataclass gives this for free. A builder is still useful when the object grows in a loop or over several functions, such as a query:

```python
class Query:
    def __init__(self, table):
        self._table = table
        self._conditions = []
        self._values = []
        self._limit = None

    def where(self, column, value):
        self._conditions.append(f"{column} = ?")
        self._values.append(value)
        return self

    def limit(self, count):
        self._limit = count
        return self

    def build(self):
        text = f"SELECT * FROM {self._table}"
        if self._conditions:
            text += " WHERE " + " AND ".join(self._conditions)
        if self._limit is not None:
            text += f" LIMIT {self._limit}"
        return text, self._values


query = Query("orders").where("state", "open")
customer = 7
if customer:
    query.where("customer_id", customer)
print(query.limit(20).build())
```

Output:
```text
('SELECT * FROM orders WHERE state = ? AND customer_id = ? LIMIT 20', ['open', 7])
```

The order of the calls does not matter, but the text always has the right order. The builder knows the rules of the language, so callers do not join text. The values stay separate and are passed as parameters. Table and column names here must come from your own code and never from users.

### Mistakes with builders

- The builder is used again after `build()`, and a shared list changes the first object. Copy in the constructor, as above.
- Required values are only checked at run time. Put them into the first call.
- A builder for a class with two fields. This is only noise.

The original description of the pattern also has a **director**, an object that calls the steps in a fixed order, so that one process can create different results, for example the same report as HTML or as plain text. In daily work you will rarely need it.

### Prototype: copy an existing object

Sometimes an object is expensive to prepare, or it was set up by a user, and you need another one like it. The **prototype** pattern creates a new object by copying an existing one and changing some values.

```python
import copy


class Shape:
    def __init__(self, kind, color, points):
        self.kind, self.color, self.points = kind, color, points

    def clone(self, **changes):
        twin = copy.deepcopy(self)
        for name, value in changes.items():
            setattr(twin, name, value)
        return twin


library = {"arrow": Shape("arrow", "black", [(0, 0), (10, 0)])}
red = library["arrow"].clone(color="red")
red.points.append((8, 2))
print(red.color, len(red.points), len(library["arrow"].points))
```

Output:
```text
red 3 2
```

The question to answer is how deep the copy goes. With a shallow copy, both arrows would share one list of points, and the original would change. Copy deeply what belongs to the object. Share what is unchangeable or lives on its own, such as a font. Do not copy identities: a copied order needs a new id.

For unchangeable objects, there is an easier way: `dataclasses.replace(order, state="paid")` creates a new one with one difference. In Java, avoid the old `clone()` method with its strange rules. Write a copy constructor or a method such as `withColor`.

### Which one when?

| Situation | Choice |
|---|---|
| few values, all required | constructor |
| many optional values in Python | named parameters |
| many optional values in Java | builder |
| built over several steps or in a loop | builder |
| like an existing one with small changes | prototype or `replace` |

> If a class needs a builder because it has 20 fields, first ask whether these are really three objects, such as address, payment and preferences.

### Exercise

Tests need users with many fields, and in each test only one value matters. Write a function `a_user(**changes)` that gives a valid user with sensible values and replaces only what the test names.

### Solution

```python
from dataclasses import dataclass, replace


@dataclass(frozen=True)
class User:
    name: str
    email: str
    country: str
    active: bool


STANDARD = User("Mina", "mina@example.com", "NO", True)


def a_user(**changes):
    return replace(STANDARD, **changes)


print(a_user(active=False))
print(a_user(country="PE").country, STANDARD.country)
```

Output:
```text
User(name='Mina', email='mina@example.com', country='NO', active=False)
PE NO
```

This is a prototype in its smallest form. Each test shows only the value that it is about. If `User` gets a new field, one line changes and not 200 tests.

### Key points

- A builder makes long creation readable, checks everything at the end, and returns a finished, unchangeable object.
- Python's named parameters replace most builders.
- Put required values into the first step, and copy lists in the constructor.
- A prototype makes new objects by copying. Decide how deep the copy goes.
- Give copied entities a new identity.

### Questions

Question: Which problem does the builder pattern solve?
Answer: Objects with many, mostly optional values. Instead of long parameter lists or many constructors, values are set in named steps, and a final step checks them together and creates a complete object that need not change afterward.

Question: Why is a builder less common in Python than in Java?
Answer: Python has named parameters with defaults and dataclasses, which already make creation readable. A builder is still useful when an object is collected in several steps, for example a query that grows by conditions.

Question: What is the danger when you copy an object with the prototype pattern?
Answer: A shallow copy shares inner objects such as lists, so a change in the copy also changes the original. Copy the parts that belong to the object, and share only unchangeable or independent ones. An entity also needs a new id.

Question: How can a builder make sure that required values are present?
Answer: Ask for them in the first call or the builder's constructor, so the code does not compile or run without them. The final build step checks rules that concern several values together.

## Singleton, object pool and other ways to control the number
Some things should exist once: the configuration, a pool of database connections, a registry. The **singleton** pattern makes a class that has only one object and gives everyone access to it. It is the best-known pattern, the most asked in interviews, and the most criticized.

### The classic form

```java
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

final class Settings {
    private Settings() { System.out.println("created"); }

    private static final class Holder {
        static final Settings INSTANCE = new Settings();
    }

    static Settings instance() { return Holder.INSTANCE; }
}

public class Main {
    public static void main(String[] args) throws InterruptedException {
        System.out.println("start");
        Set<Settings> seen = ConcurrentHashMap.newKeySet();
        List<Thread> threads = new ArrayList<>();
        for (int i = 0; i < 10; i++) {
            threads.add(new Thread(() -> seen.add(Settings.instance())));
        }
        for (Thread thread : threads) thread.start();
        for (Thread thread : threads) thread.join();
        System.out.println("objects: " + seen.size());
    }
}
```

Output:
```text
start
created
objects: 1
```

The constructor is private, so nobody else can create one. The object is created on the first call of `instance()`, because Java loads the inner class `Holder` only then. Java guarantees that loading a class is safe with several threads. So ten threads get the same object.

### The wrong ways

This version looks right and is not:

```java
static Settings instance() {
    if (instance == null) {        // two threads can both see null
        instance = new Settings();
    }
    return instance;
}
```

Two threads can both pass the test and create two objects. Ways to repair it:

| Way | Remark |
|---|---|
| create it at once in a static field | simple, created even if never used |
| `synchronized` method | right, a lock at every call |
| double-checked locking | right only with a `volatile` field |
| inner holder class | right, late creation, no lock in your code |
| `enum` with one value | right, also safe against copies by serialization |

**Double-checked locking** tests for null, takes the lock, and tests again. Without `volatile`, another thread could see the reference before the object is completely built. This detail is a favorite question.

In Python, a module is loaded once per program, so an object at module level is already a singleton: `settings = load_settings()`. A cached function also works.

### Why it is criticized

- It is a **global variable** with a nice name. Any line of code can use it, and no signature shows it.
- **Tests** influence each other, because the state survives from one test to the next. You cannot give a stand-in easily.
- "Only one" is often wrong later: a second database, two shops in one program, one object per test.
- The class has two jobs: its real work, and the control of its own number.

The better way for most cases: write a normal class, create **one object** in the place where the program is connected, and pass it to those who need it. Containers do this under the name "singleton scope". So "exactly one object" is a decision of the program, not a property of the class.

Accept a real singleton for things without changing state or with only outgoing effects, such as a logger.

### Object pool

Some objects are expensive to create, such as a database connection with its handshakes. An **object pool** keeps some of them ready. You borrow one, use it, and give it back.

```python
from collections import deque
from contextlib import contextmanager


class Pool:
    def __init__(self, create, size):
        self._free = deque(create(number) for number in range(size))

    @contextmanager
    def borrow(self):
        if not self._free:
            raise RuntimeError("pool is empty")
        item = self._free.popleft()
        try:
            yield item
        finally:
            self._free.append(item)


pool = Pool(lambda number: f"connection-{number}", size=2)
with pool.borrow() as first, pool.borrow() as second:
    print(first, second)
    try:
        with pool.borrow():
            pass
    except RuntimeError as error:
        print(error)
with pool.borrow() as again:
    print(again)
```

Output:
```text
connection-0 connection-1
pool is empty
connection-1
```

The `finally` part returns the connection even after an error. Forgetting this is the typical bug: the pool runs empty, and the program stands still. A real pool also waits for some time instead of failing at once, protects its list with a lock, tests old connections, and resets their state, so that the next user does not find an open transaction.

Do not make pools for normal objects. In Java and Python, creating a small object is cheap, and a pool makes it slower and harder.

### Other limits

A **multiton** keeps one object per key, for example one client per region. It is a dictionary with a function that creates the object at the first request. It has the same problems as the singleton if it is global.

> In an interview, write a correct singleton first. Then say why you would rather create one object at the start and inject it. This answer shows both knowledge and judgment.

### Exercise

`class Config` is a singleton with a method `get(key)`, and 30 classes call `Config.instance().get("tax")`. You want to test the tax calculation with 0% and 25%. Show a change that you can make in one class at a time.

### Solution

Give the calculation the value through its constructor, with the old way as the default:

```python
class Config:
    _values = {"tax": 19}

    @classmethod
    def get(cls, key):
        return cls._values[key]


class TaxCalculator:
    def __init__(self, percent=None):
        self.percent = Config.get("tax") if percent is None else percent

    def with_tax(self, cents):
        return cents + cents * self.percent // 100


print(TaxCalculator().with_tax(1000))
print(TaxCalculator(0).with_tax(1000), TaxCalculator(25).with_tax(1000))
```

Output:
```text
1190
1000 1250
```

Old callers still work, and tests pass a number. The class needs only the percent and not the whole configuration. When all callers pass the value, remove the default. Then the next class follows.

### Key points

- A singleton ensures one object and gives global access. The second part causes the trouble.
- Late creation without protection is wrong with several threads. Use a holder class, an enum or a static field.
- Prefer one object that is created at the start and injected.
- An object pool is for expensive things such as connections. Always give them back in `finally`.
- In Python, a module-level object is already a single object.

### Questions

Question: How do you write a thread-safe singleton in Java?
Answer: The simplest ways are an enum with one value or a static inner holder class. The class loader creates the object once and safely, and only at first use. Double-checked locking also works, but only if the field is volatile.

Question: Why must the field be volatile in double-checked locking?
Answer: Without it, another thread may see the reference before the constructor's writes are visible, so it could use an object that is only partly built. Volatile forbids this reordering and makes the write visible.

Question: Why is the singleton often called an anti-pattern?
Answer: It is global state: dependencies are hidden, tests influence each other, and a second object is impossible when you need it. Usually it is better to create one object at the start of the program and pass it on.

Question: What do you watch when you use a connection pool?
Answer: Each connection must be returned, also after errors. The pool needs a maximum size, a waiting time, a test for dead connections and a reset of state. The size must fit what the database can handle, over all servers together.
