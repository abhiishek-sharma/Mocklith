---
title: Patterns for structure
level: intermediate
---

## Adapter and facade: making foreign code pleasant
Your code expects one shape, and a library has another. Or a system has twenty classes, and you need one simple action. Two patterns help. An **adapter** changes the shape of something. A **facade** makes something large simple. Both put a class between your code and foreign code, but for different reasons.

### Adapter

Your shop has an interface for payments: `pay(cents)` returns True or False. A provider's library has `make_transaction(amount_text, currency)` and returns a dictionary. You cannot change the library, and you should not change the shop for it. Write a translator.

```python
class VendorClient:
    """Foreign code that we cannot change."""
    def make_transaction(self, amount, currency):
        ok = float(amount) < 500
        return {"status": "OK" if ok else "DECLINED", "value": amount}


class VendorPayments:
    def __init__(self, client, currency="EUR"):
        self._client = client
        self._currency = currency

    def pay(self, cents):
        amount = f"{cents // 100}.{cents % 100:02d}"
        answer = self._client.make_transaction(amount, self._currency)
        return answer["status"] == "OK"


def checkout(cents, payments):
    return "thank you" if payments.pay(cents) else "please try another card"


payments = VendorPayments(VendorClient())
print(checkout(1999, payments))
print(checkout(99_900, payments))
```

Output:
```text
thank you
please try another card
```

`checkout` knows cents and True or False. All knowledge about texts with a point, currencies and status words is in the adapter. If you change the provider, you write one new adapter.

A good adapter translates everything that is foreign: units, names, and also **errors**. If the library raises `VendorTimeout`, turn it into your own `PaymentUnavailable`. Otherwise foreign names spread through your code after all. In domain modelling, a whole layer of such translators is called an **anti-corruption layer**.

Keep decisions out of it. "Retry three times" or "use another provider" is not translation. Put that around it.

The form above holds the foreign object as a part and is called an **object adapter**. A **class adapter** inherits from the foreign class instead. The first is nearly always better, for the reasons of the lesson on composition.

### Facade

To send a parcel, a program must check the address, choose a carrier, print a label and inform the customer. If each screen does these steps itself, each must know four classes and their order. A **facade** offers one simple entrance.

```python
class Addresses:
    def clean(self, text):
        return " ".join(text.split()).title()


class Carriers:
    def cheapest(self, grams):
        return "post" if grams < 2000 else "truck"


class Labels:
    def make(self, address, carrier):
        return f"{carrier.upper()} -> {address}"


class Shipping:
    def __init__(self, addresses, carriers, labels):
        self._addresses = addresses
        self._carriers = carriers
        self._labels = labels

    def send(self, address, grams):
        clean = self._addresses.clean(address)
        carrier = self._carriers.cheapest(grams)
        return self._labels.make(clean, carrier)


shipping = Shipping(Addresses(), Carriers(), Labels())
print(shipping.send("  main   street 5, oslo", 800))
print(shipping.send("harbor 1, bergen", 9000))
```

Output:
```text
POST -> Main Street 5, Oslo
TRUCK -> Harbor 1, Bergen
```

The parts are still there. An expert who needs only the carriers can use them directly. A facade does not forbid, it only makes the usual case easy. It should contain steps and order, not new rules. If it grows to 40 methods, it has become a new problem: divide it by topic.

### Compared with neighbors

Four patterns wrap an object, and interviewers ask how they differ:

| Pattern | Interface after wrapping | Purpose |
|---|---|---|
| Adapter | another one | make it fit |
| Facade | a new, simpler one for many objects | make it easy |
| Decorator | the same one | add behavior |
| Proxy | the same one | control access |

The structure in code can look the same. The intention makes the difference.

### In practice

You meet adapters everywhere. A driver translates a common database interface into the protocol of one product. In tests you may write an adapter that makes an old logging class look like the new one. A typical facade is a client library that hides requests, tokens and retries behind `client.upload(file)`.

A good habit: do not let a foreign library appear in more than one or two of your files. When its new version changes names, you repair one adapter and not a hundred places.

> Define your own interface first, from the need of your code. If you copy the shape of the first vendor, the "adapter" for this vendor is empty, and the second vendor will not fit.

### Exercise

Your code works with `sensor.celsius()`. A new device gives `read()` in tenths of a degree Fahrenheit, and returns -9999 when it has no value. Write the adapter. Raise your own error `NoReading` in the last case.

### Solution

```python
class NoReading(Exception):
    pass


class FahrenheitSensor:
    def __init__(self, device):
        self._device = device

    def celsius(self):
        raw = self._device.read()
        if raw == -9999:
            raise NoReading("device has no value")
        return round((raw / 10 - 32) * 5 / 9, 1)


class FakeDevice:
    def __init__(self, value):
        self.value = value

    def read(self):
        return self.value


print(FahrenheitSensor(FakeDevice(716)).celsius())
try:
    FahrenheitSensor(FakeDevice(-9999)).celsius()
except NoReading as error:
    print(error)
```

Output:
```text
22.0
device has no value
```

The unit, the scale and the special number stay inside the adapter. Without the check, your program would show a temperature of -573 degrees one day.

### Key points

- An adapter gives an existing object the interface that your code expects.
- Translate units, names and errors, and leave decisions outside.
- A facade gives one simple entrance to several parts and does not lock the parts away.
- Adapter changes the interface, decorator and proxy keep it.
- Keep a foreign library behind one class of your own.

### Questions

Question: What is the difference between an adapter and a facade?
Answer: An adapter makes one existing thing fit an interface that the caller already expects. A facade defines a new, simple interface for a group of classes to make usual tasks easy. The first is about fitting, the second about simplicity.

Question: Why should an adapter also translate exceptions?
Answer: If foreign exceptions pass through, the calling code must import and handle the types of the library, so it depends on it again. Own exceptions keep the border closed, and the library can be replaced without touching the callers.

Question: When does a facade become a problem?
Answer: When it collects all operations of a system and business rules as well. Then everyone depends on one huge class. Keep it to the order of steps for common cases, and make several small facades by topic.

Question: Object adapter or class adapter: which do you prefer?
Answer: The object adapter, which holds the foreign object as a field. It works with subclasses and stand-ins of that object and shows only the methods that I want. A class adapter inherits everything from the foreign class and binds itself to one concrete class.

## Decorator and proxy: the same interface, something more
You have a class that loads prices, and it works. Now you want to log each call. Then you want a cache. Then retries, but only for one of the uses. If you add all this to the class, it gets four jobs. If you use subclasses, you need `LoggingPrices`, `CachingPrices`, `LoggingCachingPrices` and so on.

A **decorator** is an object that has the same interface as the object it wraps. It does something before or after, and passes the call on. Because the interface is the same, decorators can be put into each other in any order.

```python
class Prices:
    def get(self, product):
        return {"tea": 300, "milk": 120}[product]


class Logged:
    def __init__(self, inner, log):
        self._inner, self._log = inner, log

    def get(self, product):
        self._log.append(f"asked for {product}")
        return self._inner.get(product)


class Cached:
    def __init__(self, inner):
        self._inner, self._known = inner, {}

    def get(self, product):
        if product not in self._known:
            self._known[product] = self._inner.get(product)
        return self._known[product]


for build in (lambda log: Cached(Logged(Prices(), log)),
              lambda log: Logged(Cached(Prices()), log)):
    log = []
    prices = build(log)
    print(prices.get("tea"), prices.get("tea"), len(log))
```

Output:
```text
300 300 1
300 300 2
```

The order matters. In the first version, the cache is outside, so the second call never reaches the log. In the second version, the log is outside and sees both calls. Neither is wrong. They answer different questions: "what did we ask the source?" and "what was asked at all?"

### Rules for good decorators

- It keeps all promises of the interface. A cache that returns old values changes a promise if callers expect fresh ones, so say it.
- It does one thing.
- It passes on every method. With a large interface this is tiring, which is one more reason for small interfaces.
- It does not ask for the type of the inner object.

A disadvantage: identity is lost. `prices is original` is false, and `isinstance` checks for the inner class fail. And a stack of six decorators is hard to follow in a debugger.

### Python's @decorator

Python has a syntax with the same name. It wraps a **function**, not an object, but the idea is equal:

```python
from functools import wraps


def retry(times, on):
    def decorate(function):
        @wraps(function)
        def wrapper(*args):
            for attempt in range(1, times + 1):
                try:
                    return function(*args)
                except on:
                    if attempt == times:
                        raise
                    print("attempt", attempt, "failed")
        return wrapper
    return decorate


calls = {"count": 0}


@retry(times=3, on=ConnectionError)
def load(name):
    calls["count"] += 1
    if calls["count"] < 3:
        raise ConnectionError
    return f"content of {name}"


print(load("a.txt"), "/", load.__name__)
```

Output:
```text
attempt 1 failed
attempt 2 failed
content of a.txt / load
```

`wraps` copies the name and description of the original, so that error messages stay clear. The wrapping is fixed when the function is defined. With objects, you choose it when you connect the program.

In Java, the input and output classes are the known example: `new BufferedReader(new InputStreamReader(stream))`. Each layer adds one ability.

### Proxy

A **proxy** also has the same interface, but it stands **in place of** the real object and controls access to it. Three common kinds:

- **Virtual proxy**: creates the expensive object only when it is first needed (lazy loading).
- **Protection proxy**: checks rights before it passes the call on.
- **Remote proxy**: looks like a local object and sends the call over the network.

```python
class Report:
    def __init__(self, name):
        print("loading", name)
        self.text = f"secret numbers of {name}"

    def read(self, user):
        return self.text


class GuardedReport:
    def __init__(self, name, readers):
        self._name, self._readers, self._real = name, readers, None

    def read(self, user):
        if user not in self._readers:
            return "not allowed"
        if self._real is None:
            self._real = Report(self._name)
        return self._real.read(user)


report = GuardedReport("March", readers={"mina"})
print(report.read("omar"))
print(report.read("mina"))
print(report.read("mina"))
```

Output:
```text
not allowed
loading March
secret numbers of March
secret numbers of March
```

The report is loaded only at the first allowed call, and only once.

### Decorator or proxy?

| Question | Decorator | Proxy |
|---|---|---|
| Purpose | add behavior | control access |
| Who creates the inner object? | the caller passes it in | often the proxy itself |
| Several around each other? | usual | seldom |
| Does the caller know? | builds the stack itself | often not |

A cache is on the border and can be called either. In an interview, explain the intention, not the label.

Frameworks use generated proxies. If you write `@Transactional` above a method in a Java framework, the framework gives others a proxy that begins and ends the transaction around your method. This explains a well-known trap: if one method of the class calls another one of the same object, the call does not pass the proxy, and no transaction starts.

> Object-relational mappers use virtual proxies to load related rows late. It is comfortable, and it can cause one query per row in a loop. Look at the queries that your code really makes.

### Exercise

Add a decorator `Limited(inner, maximum)` to the price example. After `maximum` calls it raises an error. Where do you put it in relation to the cache if the provider allows only 100 requests a day?

### Solution

```python
class Prices:
    def get(self, product):
        return 300


class Limited:
    def __init__(self, inner, maximum):
        self._inner, self._left = inner, maximum

    def get(self, product):
        if self._left == 0:
            raise RuntimeError("limit reached")
        self._left -= 1
        return self._inner.get(product)


prices = Limited(Prices(), maximum=2)
print(prices.get("tea"), prices.get("tea"))
try:
    prices.get("tea")
except RuntimeError as error:
    print(error)
```

Output:
```text
300 300
limit reached
```

It belongs inside the cache: `Cached(Limited(Prices(), 100))`. Only calls that really go to the provider are counted. Outside the cache, it would also count answers that cost nothing.

### Key points

- A decorator has the same interface as the inner object and adds one behavior.
- Decorators can be combined, and their order changes the result.
- A proxy has the same interface too, and controls access: late creation, rights, distance.
- The structure is the same, the intention differs.
- Many small layers are flexible and harder to debug.

### Questions

Question: Why use a decorator instead of a subclass?
Answer: Decorators can be combined freely at run time, while subclasses need one class for each combination. A decorator also works with every implementation of the interface, and depends only on public methods.

Question: What is the difference between a proxy and a decorator?
Answer: Both wrap an object with the same interface. A decorator adds behavior and is stacked on purpose by the caller. A proxy controls access to the object, for example by late creation, rights or a network, and often creates the real object itself.

Question: You put a cache and a log around a service. Does the order matter?
Answer: Yes. With the cache outside, the log sees only calls that missed the cache. With the log outside, it sees all calls. The right order depends on what you want to know.

Question: Why does an annotation such as a transaction sometimes not work when a method calls another one of its own class?
Answer: The framework adds the behavior in a proxy around the object. A call from inside goes directly to the object and not through the proxy, so the added behavior does not run.

## Composite, bridge and flyweight
Three more patterns deal with structure. Composite is for trees, bridge is for two directions of variation, and flyweight is for very many small objects.

### Composite: treat one and many alike

A folder contains files and other folders. A menu contains entries and submenus. A bill of materials contains parts and groups of parts. If each program that walks through such a tree must ask "is it one or a group?", the question is everywhere. The **composite** pattern gives both the same interface.

```python
class File:
    def __init__(self, name, size):
        self.name, self._size = name, size

    def size(self):
        return self._size

    def lines(self, depth=0):
        return ["  " * depth + f"{self.name} ({self.size()})"]


class Folder:
    def __init__(self, name, *children):
        self.name, self.children = name, list(children)

    def size(self):
        return sum(child.size() for child in self.children)

    def lines(self, depth=0):
        result = ["  " * depth + f"{self.name}/ ({self.size()})"]
        for child in self.children:
            result += child.lines(depth + 1)
        return result


home = Folder("home", File("a.txt", 3),
              Folder("photos", File("sea.jpg", 40), File("sun.jpg", 25)))
print("\n".join(home.lines()))
```

Output:
```text
home/ (68)
  a.txt (3)
  photos/ (65)
    sea.jpg (40)
    sun.jpg (25)
```

`home.size()` asks its children, and each child knows how to answer. The caller never asks what kind it has. A folder in a folder in a folder needs no extra code.

A design question comes up: should `File` have a method `add(child)`? If yes, both are fully equal, but `file.add` can only fail, which breaks the substitution principle. If no, the caller must know that it has a folder before adding. The second is usually better: a common interface for what makes sense for both, and `add` only on the group.

Take care that no folder contains itself, directly or through others. The walk would never end. In deep trees, also think about storing sums instead of calculating them each time.

### Bridge: two things that vary independently

A remote control can be simple or advanced. The device can be a television or a radio. With inheritance you get four classes, then six, then nine. The **bridge** pattern divides the two dimensions into two hierarchies and connects them by a field.

```java
interface Device {
    void volume(int level);
    int volume();
}

class Radio implements Device {
    private int level = 3;
    public void volume(int value) { level = Math.max(0, Math.min(10, value)); }
    public int volume() { return level; }
}

class Television implements Device {
    private int level = 20;
    public void volume(int value) { level = Math.max(0, Math.min(100, value)); }
    public int volume() { return level; }
}

class Remote {
    protected final Device device;
    Remote(Device device) { this.device = device; }
    void louder() { device.volume(device.volume() + 1); }
}

class AdvancedRemote extends Remote {
    AdvancedRemote(Device device) { super(device); }
    void mute() { device.volume(0); }
}

public class Main {
    public static void main(String[] args) {
        Remote simple = new Remote(new Television());
        simple.louder();
        AdvancedRemote advanced = new AdvancedRemote(new Radio());
        advanced.louder();
        System.out.print(simple.device.volume() + " " + advanced.device.volume());
        advanced.mute();
        System.out.println(" " + advanced.device.volume());
    }
}
```

Output:
```text
21 4 0
```

Two kinds of remotes and two devices are four classes for four combinations. With five devices you have seven classes for ten combinations. Remotes speak in words of the user (`louder`, `mute`), devices offer simple basic steps.

This looks like the strategy pattern of the next chapter, and like plain composition. The difference is the intention. A strategy exchanges one algorithm. A bridge separates two whole hierarchies from the start, so that both can grow. An adapter, by contrast, repairs a misfit afterward.

### Flyweight: share what is equal

A map shows a million trees. Each tree has a position, and also a picture, a color and a name. There are only four kinds. If each tree object holds its own picture, memory is full. The **flyweight** pattern separates two kinds of state:

- **Intrinsic** state is the same for many objects and does not change, such as the picture. Share it.
- **Extrinsic** state is different for each one, such as the position. Keep it outside or pass it in.

```python
class TreeKind:
    _known = {}

    def __new__(cls, name, color):
        key = (name, color)
        if key not in cls._known:
            kind = super().__new__(cls)
            kind.name, kind.color = key
            kind.picture = f"picture of a {color} {name}"
            cls._known[key] = kind
        return cls._known[key]

    def draw(self, x, y):
        return f"{self.picture} at {x},{y}"


places = [(x, x * 2, TreeKind("oak" if x % 2 else "pine", "green"))
          for x in range(10_000)]
print(len(places), "trees,", len(TreeKind._known), "kinds")
print(places[1][2] is places[3][2], places[3][2].draw(3, 6))
```

Output:
```text
10000 trees, 2 kinds
True picture of a green oak at 3,6
```

Ten thousand trees share two heavy objects. The shared object must not change, because a new color for one tree would change thousands. Many languages use the idea inside: Java shares small `Integer` values and text constants, and Python shares small numbers. That is why comparing them with `==` in Java or `is` in Python sometimes looks right by accident.

Use it only when you have measured a memory problem. Otherwise it only makes code harder.

| Pattern | Sign that you need it |
|---|---|
| Composite | "a group contains items and groups" |
| Bridge | class names with two independent words, such as `RadioAdvancedRemote` |
| Flyweight | very many objects with the same large data |

> For composites, write down the words "part" and "whole" and ask what both can answer. This common answer is the interface.

### Exercise

A price list has articles and packages. A package contains articles or other packages and gives a discount in percent on the sum of its content. Write `price()` for both.

### Solution

```python
class Article:
    def __init__(self, cents):
        self.cents = cents

    def price(self):
        return self.cents


class Package:
    def __init__(self, discount, *parts):
        self.discount, self.parts = discount, parts

    def price(self):
        total = sum(part.price() for part in self.parts)
        return total * (100 - self.discount) // 100


breakfast = Package(10, Article(300), Article(200))
weekend = Package(20, breakfast, Article(550))
print(breakfast.price(), weekend.price())
```

Output:
```text
450 800
```

The inner package is asked for its price like any article. 300 + 200 with 10% less is 450. 450 + 550 with 20% less is 800. Notice that the rounding happens at each level. If the business wants to round only once, return an exact fraction and round at the outside.

### Key points

- Composite: single items and groups share an interface, and groups ask their children.
- Offer methods such as `add` only on the group.
- Bridge: two independent hierarchies, connected by a field, add up instead of multiplying.
- Flyweight: share the unchangeable part, and keep the individual part outside.
- Shared objects must never change.

### Questions

Question: Give an example of the composite pattern and say what it simplifies.
Answer: Files and folders both offer `size()`. A folder adds up its children, which can be folders again. Code that uses the tree treats one item and a whole branch in the same way and needs no question about the kind.

Question: What is the difference between bridge and strategy?
Answer: The structure is alike: an object uses another one through an interface. Strategy exchanges one algorithm inside a class. Bridge separates two hierarchies that both grow, such as remotes and devices, and is planned from the start to avoid a product of classes.

Question: What are intrinsic and extrinsic state?
Answer: Intrinsic state is independent of the place of use, equal for many objects and unchangeable, so it can be shared. Extrinsic state differs per use, such as a position, and is stored outside or passed as a parameter.

Question: Where does flyweight appear in standard libraries?
Answer: Java caches small Integer values and shares equal text constants, and Python shares small integers. This saves memory, and it also explains why comparing identities instead of values can be right for small numbers and wrong for large ones.
