---
title: Python
group: languages
summary: Write clear Python, then learn what the interpreter does with names, objects, threads and memory.
aliases: Python 3, Python3, CPython
---

# Basic

## Names point at objects
A Python variable is a name that points at an object, not a box that holds a value. Writing `b = a` gives the same object a second name. Nothing is copied. Lists, dicts and sets are mutable, so a change made through one name is visible through the other. Numbers, strings and tuples are immutable, so an operation on them gives you a new object instead. Use `==` to compare values and `is` to ask whether two names point at the same object. The common trap is passing a list to a function and being surprised that the caller's list changed.

```python
a = [1, 2]
b = a
b.append(3)
print(a)

c = a.copy()
c.append(4)
print(a, a == c, a is b)
```

Output:
```text
[1, 2, 3]
[1, 2, 3] False True
```

Question: After b = a, where a is a list, why does appending to b also change what you see through a?
Answer: Assignment does not copy the list. Both names point at the same mutable object, so a change through either name is seen by both. Make a copy, for example with a.copy(), when you need a separate list.

## Choosing list, tuple, set or dict
Pick the container by how you will use it. A list keeps order and can grow. A tuple is a fixed group of values, such as a row of data, and can be a dict key when everything inside it is hashable. A set holds unique items. A dict maps keys to values and remembers insertion order. The big difference is lookup. `x in some_list` checks items one by one, while a set or dict uses a hash and takes about the same time however large it gets. A common mistake is testing membership in a long list inside a loop.

```python
seen = set()
repeats = []
for word in ["red", "blue", "red", "green", "blue"]:
    if word in seen:
        repeats.append(word)
    seen.add(word)
print(repeats)

ages = {"Mina": 31, "Omar": 28}
print(ages.get("Lena", "unknown"))
```

Output:
```text
['red', 'blue']
unknown
```

Question: You check thousands of times whether an item was already seen. Why is a set better than a list for this?
Answer: A list is searched item by item, so each check gets slower as it grows. A set uses the item's hash to go almost straight to it, so a check takes about constant time on average.

## Default arguments are created once
Python evaluates a default argument one time, when the `def` line runs, not on every call. With an immutable default such as `0` or `None` you never notice. With a list or dict, every call that uses the default shares the same object, so data from one call leaks into the next. The usual fix is to use `None` as the default and create the new list inside the function.

```python
def add_bad(item, items=[]):
    items.append(item)
    return items


def add_good(item, items=None):
    if items is None:
        items = []
    items.append(item)
    return items


add_bad("a")
print(add_bad("b"))
add_good("a")
print(add_good("b"))
```

Output:
```text
['a', 'b']
['b']
```

Question: Why is an empty list a risky default argument, and what do you write instead?
Answer: The list is created once when the function is defined, so every call that uses the default shares and changes the same list. Use None as the default and create a new list inside the function when the argument is None.

## Comprehensions build collections
A comprehension builds a list, dict or set from something you can loop over, with an optional filter. It says what the result is, where a loop with `append` says how to build it step by step. Swap the square brackets for round ones and you get a generator expression, which makes one item at a time and saves memory when you only need a sum or a single pass. Keep comprehensions short. When you need several conditions or a side effect such as printing, a normal loop is easier to read.

```python
prices = {"pen": 2, "bag": 40, "lamp": 25}
costly = [name for name, price in prices.items() if price > 20]
doubled = {name: price * 2 for name, price in prices.items()}
total = sum(price for price in prices.values() if price > 20)
print(costly)
print(doubled)
print(total)
```

Output:
```text
['bag', 'lamp']
{'pen': 4, 'bag': 80, 'lamp': 50}
65
```

Question: When would you use a generator expression instead of a list comprehension?
Answer: When you only go through the values once, for example to sum them. A generator expression makes one value at a time, so it does not hold the whole list in memory.

# Intermediate

## Generators pause and continue
A function that contains `yield` is a generator function. Calling it runs none of its body. It returns a generator, and each `next()` or loop step runs the body until the next `yield`, then pauses with its local variables kept. This lets you process a huge file or an endless stream while holding one item in memory. The trap is that a generator can be used only once. When it is finished, looping over it again gives nothing and raises no error.

```python
def countdown(n):
    print("started")
    while n > 0:
        yield n
        n -= 1


numbers = countdown(3)
print("created")
print(next(numbers))
print(list(numbers))
print(list(numbers))
```

Output:
```text
created
started
3
[2, 1]
[]
```

Question: Why can a generator handle a file far larger than memory, and what happens if you loop over it twice?
Answer: It produces one item at a time and pauses in between, so the whole file is never held in memory. After the first full loop it is finished, so a second loop silently gives no items.

## Decorators wrap a function
Functions are objects, so you can pass one to another function and get a new one back. A decorator does exactly that. Writing `@log_calls` above a function is the same as `add = log_calls(add)`. It is useful for behavior you want around many functions, such as logging, caching, retries or permission checks. The decorator itself runs once, when the function is defined, while the wrapper runs on every call. Use `functools.wraps`, or the wrapped function loses its own name and docstring, which confuses debugging tools.

```python
from functools import wraps


def log_calls(func):
    @wraps(func)
    def wrapper(*args, **kwargs):
        print("calling", func.__name__, args)
        return func(*args, **kwargs)

    return wrapper


@log_calls
def add(a, b):
    return a + b


print(add(2, 3))
print(add.__name__)
```

Output:
```text
calling add (2, 3)
5
add
```

Question: What does the @ line above a function really do, and why should the wrapper use functools.wraps?
Answer: It passes the function to the decorator and binds the name to whatever comes back, usually a wrapper. functools.wraps copies the original name and docstring onto the wrapper, so logs, help text and debuggers still show the right function.

## Context managers clean up for you
A `with` block promises that cleanup runs when you leave the block, whether it ends normally, returns early or raises an exception. That is why you open files and take locks this way. An object supports `with` by having `__enter__` and `__exit__` methods. The easy way to write your own is `contextlib.contextmanager`: the code before `yield` is the setup and the code after it is the cleanup. Put the `yield` inside `try` and `finally`. Without that, an exception in the block skips your cleanup.

```python
from contextlib import contextmanager


@contextmanager
def connection(name):
    print("open", name)
    try:
        yield name.upper()
    finally:
        print("close", name)


try:
    with connection("db") as conn:
        print("using", conn)
        raise ValueError("bad query")
except ValueError as error:
    print("caught", error)
```

Output:
```text
open db
using DB
close db
caught bad query
```

Question: In a contextmanager function, why do you put the yield inside try and finally?
Answer: If the with block raises, the exception appears at the yield line. The finally part makes sure the cleanup still runs before the exception continues to the caller.

## Equality and hashing go together
By default two objects are equal only if they are the same object. Define `__eq__` to compare by value. Sets and dicts also need `__hash__`, and there is one rule: objects that are equal must have the same hash. If a class defines `__eq__` and not `__hash__`, Python makes its objects unhashable to protect that rule. A frozen dataclass writes both methods for you from the fields. Do not build a hash from fields that can change, because an object whose hash changes can no longer be found in its set or dict.

```python
from dataclasses import dataclass


@dataclass
class Draft:
    title: str


@dataclass(frozen=True)
class Point:
    x: int
    y: int


print(Draft("a") == Draft("a"))
print(len({Point(1, 2), Point(1, 2)}))
try:
    {Draft("a")}
except TypeError:
    print("Draft cannot go in a set")
```

Output:
```text
True
1
Draft cannot go in a set
```

Question: Why should an object used as a dict key not change the fields its hash is built from?
Answer: The dict stores the entry in a place chosen by the hash. If the fields change, the hash changes, so a later lookup searches the wrong place and does not find the entry even though it is still there.

# Advanced

## The GIL and choosing threads or processes
In the standard CPython build, the global interpreter lock lets only one thread run Python bytecode at a time. Threads still help when the work waits on the network or disk, because the lock is released during most blocking input and output. They do not speed up pure Python calculation. For that, use processes, which each have their own interpreter, or a library that releases the lock while it works in C. Newer versions also offer an optional free-threaded build without the GIL. The GIL does not make your code safe: `counter += 1` is a read, an add and a write, so shared changes still need a `Lock`.

```python
import threading

counter = 0
lock = threading.Lock()


def work():
    global counter
    for _ in range(10_000):
        with lock:
            counter += 1


threads = [threading.Thread(target=work) for _ in range(4)]
for thread in threads:
    thread.start()
for thread in threads:
    thread.join()
print(counter)
```

Output:
```text
40000
```

Question: Your program resizes images in pure Python and adding threads does not make it faster. Why, and what would you try?
Answer: The GIL lets one thread run Python code at a time, so CPU work in threads takes turns. Use several processes, or a library that does the heavy work outside the GIL. Threads mainly help when the program waits on input and output.

## One event loop, many tasks with asyncio
With `asyncio`, one thread runs an event loop that switches between tasks. A task gives up control only at an `await` that really has to wait, so thousands of open connections can share one thread cheaply. Calling an `async def` function only creates a coroutine. Nothing runs until you await it or make it a task. A `TaskGroup` starts tasks together and waits for all of them, and if one fails it cancels the rest. The classic mistake is a blocking call such as `time.sleep` or a long calculation inside a coroutine. It stops the whole loop. Move it to a thread with `asyncio.to_thread`, or to a process.

```python
import asyncio


async def fetch(name, delay):
    await asyncio.sleep(delay)
    print("done", name)
    return name


async def main():
    async with asyncio.TaskGroup() as group:
        slow = group.create_task(fetch("slow", 0.2))
        fast = group.create_task(fetch("fast", 0.05))
    print(slow.result(), fast.result())


asyncio.run(main())
```

Output:
```text
done fast
done slow
slow fast
```

Question: One coroutine in your server calls time.sleep(5). What happens to all the other requests, and why?
Answer: They all stop for five seconds. The event loop runs in one thread and can switch only at an await that waits, so a blocking call holds the thread. Use asyncio.sleep, or move blocking work to a thread or process.

## Descriptors power attribute access
When you read `order.quantity`, Python looks at the class as well as the object. If the class attribute has a `__get__` method, it is a descriptor and Python calls that method. This is how methods receive `self` and how `property` works. A descriptor that also has `__set__` is a data descriptor and wins over the object's own `__dict__`. One with only `__get__` loses to it, which is why you can hide a method by setting an attribute with the same name. Write your own descriptor when several fields share one rule. For a single field, `property` is simpler.

```python
class Positive:
    def __set_name__(self, owner, name):
        self.name = name

    def __get__(self, instance, owner=None):
        return self if instance is None else instance.__dict__[self.name]

    def __set__(self, instance, value):
        if value <= 0:
            raise ValueError(f"{self.name} must be positive")
        instance.__dict__[self.name] = value


class Order:
    quantity = Positive()
    price = Positive()


order = Order()
order.quantity = 3
print(order.quantity)
try:
    order.price = -1
except ValueError as error:
    print(error)
```

Output:
```text
3
price must be positive
```

Question: When would you write a descriptor instead of using property?
Answer: When the same rule applies to several attributes or classes, such as checking that a value is positive. The descriptor holds the rule once and is reused, while property would repeat it for each attribute.

## Reference counts and the cycle collector
CPython counts the references to each object and frees the object as soon as its count reaches zero. That is quick and predictable, but two objects that point at each other never reach zero. A separate garbage collector looks for such cycles from time to time and frees them. Memory that keeps growing is usually not a collector failure. Something still refers to the objects, such as a module-level cache, a list of callbacks or a closure. Limit the cache, or use `weakref` for links that should not keep an object alive. `tracemalloc` shows where memory was allocated.

```python
import gc
import weakref


class Node:
    pass


gc.disable()
a, b = Node(), Node()
a.other, b.other = b, a
watch = weakref.ref(a)
del a, b
print(watch() is None)
gc.collect()
print(watch() is None)
```

Output:
```text
False
True
```

Question: Python counts references, so why does it also need a garbage collector?
Answer: Objects that refer to each other keep each other's count above zero even when nothing else can reach them. The collector finds these unreachable cycles and frees them.
