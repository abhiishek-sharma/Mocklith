---
title: Performance, memory and how CPython works
level: advanced
---

## Measure first, then make it faster
Programmers guess badly which line is slow. If you improve a part that takes 2 percent of the time, the user will not notice, even if that part becomes free. So the order is always the same: measure, change one thing, measure again.

### Measuring a small piece

`timeit` runs a piece of code many times and shows the time for one run. It is right for comparing two ways to write the same line.

```bash
python -m timeit -s "data = list(range(1000))" "999 in data"
python -m timeit -s "data = set(range(1000))" "999 in data"
```

`-s` is the preparation, which is not measured. On a normal computer the first takes some microseconds, and the second some dozens of nanoseconds. That is a difference of a hundred times or more.

### Finding the slow part of a program

A **profiler** shows where the time goes. `cProfile` counts every call.

```bash
python -m cProfile -s cumtime report.py
```

```text
   ncalls  tottime  percall  cumtime  percall filename:lineno(function)
        1    0.002    0.002    4.310    4.310 report.py:40(main)
     1200    0.051    0.000    4.102    0.003 report.py:12(find_user)
  1200000    3.980    0.000    3.980    0.000 report.py:8(same_name)
```

`tottime` is the time inside the function itself. `cumtime` includes everything that it calls. Here `same_name` is called 1.2 million times. The function is not slow. There are too many calls, 1000 for each user, so somebody searches a list where a dict belongs.

`cProfile` slows the program down and makes many small calls look worse than they are. A **sampling** profiler, such as the package py-spy, looks at a running program many times each second. It costs little and can be used in production.

### The order of cures

1. **Do less.** Remove work that is not needed: the same calculation in each turn of a loop, a database query for each row, columns that nobody reads.
2. **Choose a better structure.** A dict or set for a search. A heap for the smallest item. This changes how the time grows.
3. **Use the built-in tools.** `sum`, `sorted`, `join`, comprehensions, `Counter` and `itertools` run their loops in C.
4. **Remember results** with `functools.lru_cache`.
5. **Use a library in C** for many numbers, such as NumPy, which works on whole arrays.
6. **Use several cores**, or write the one hot function in C or Rust.

The first two win factors of 10 or 1000. Small tricks, such as copying a global name to a local one, win a few percent and cost readability.

```python
import time


def pairs_slow(numbers, target):
    return sum(
        numbers[i] + numbers[j] == target
        for i in range(len(numbers))
        for j in range(i + 1, len(numbers))
    )


def pairs_fast(numbers, target):
    seen, found = {}, 0
    for number in numbers:
        found += seen.get(target - number, 0)
        seen[number] = seen.get(number, 0) + 1
    return found


numbers = [n % 500 for n in range(1500)]
start = time.perf_counter()
slow = pairs_slow(numbers, 400)
middle = time.perf_counter()
fast = pairs_fast(numbers, 400)
end = time.perf_counter()
print(slow, fast, (middle - start) > 10 * (end - middle))
```

Output:
```text
1803 1803 True
```

Both count the pairs that add up to 400. The first looks at every pair, more than a million. The second asks for each number how many partners it has seen before, so it needs 1500 steps.

### How the work grows

People describe growth with **big O**. `O(n)` means that twice the data needs about twice the time.

| Growth | Name | 1000 items | 1,000,000 items | Example |
|---|---|---|---|---|
| `O(1)` | constant | 1 | 1 | dict lookup |
| `O(log n)` | logarithmic | 10 | 20 | `bisect` |
| `O(n)` | linear | 1000 | 1,000,000 | one loop |
| `O(n log n)` | | 10,000 | 20,000,000 | `sorted` |
| `O(n²)` | quadratic | 1,000,000 | 1,000,000,000,000 | loop in a loop |

A hidden loop counts too. `x in some_list`, `list.pop(0)`, `list.index` and a slice are each linear. Inside another loop, they make it quadratic.

### Waiting is not calculating

If a program is slow and the processor is idle, it waits. Then faster code does not help. Look for missing database indexes, for many small requests where one would do, and for work that could overlap. For a service, measure the time of each part of a request in production, because your test data is too small and too friendly.

### Exercise

This code is slow for long lists: for each word in `words`, it checks `if word not in result: result.append(word)`, and at the end it builds a text with `text = text + word + " "` in a loop. Name both problems and write a fast version. `["b", "a", "b"]` gives `"b a"`.

### Solution

```python
def unique_text(words):
    return " ".join(dict.fromkeys(words))


print(unique_text(["b", "a", "b"]))
print(len(unique_text(str(n % 5000) for n in range(200_000)).split()))
```

Output:
```text
b a
5000
```

`word not in result` searches a growing list, so the total is quadratic. A dict checks in constant time and keeps the order. Joining once avoids copying the growing text again and again. The second line shows that 200,000 words are no problem.

### Key points

- Measure before and after each change. Use `timeit` for a line and a profiler for a program.
- Many calls to a fast function are a sign of the wrong data structure.
- Do less work and choose better structures first. Small tricks come last.
- `in` on a list, `pop(0)` and slices are hidden loops.
- If the processor is idle, look for waiting, not for slow code.

### Questions

Question: A Python script is slow. What do you do first?
Answer: I measure with a profiler on realistic data to see where the time goes, and I check whether it calculates or waits. Then I fix the largest part, usually too many calls or the wrong data structure, and measure again.

Question: What is the difference between tottime and cumtime in cProfile?
Answer: tottime is the time spent in the function's own code. cumtime also includes the functions that it calls. I sort by cumtime to find the expensive path and look at tottime to find the function that does the work.

Question: How do you find out why a service is slow in production, not on your machine?
Answer: I look at measured times for each part of a request, such as database, other services and own code. A sampling profiler can watch the running process with little cost. Then I compare the amount of data, since small test data hides quadratic work and missing indexes.

Question: Why can a comprehension or sum be faster than your own loop?
Answer: The loop control and the adding of items run in C or with fewer steps of the interpreter, while my own loop runs several bytecode instructions for each item. The gain is a constant factor. It does not change how the work grows.

## Memory: reference counts, cycles and leaks
You never free memory by hand in Python. Still, programs run out of memory, and interviewers ask how it works. This lesson explains who cleans up, and why it sometimes does not happen.

### Counting references

Every object in CPython has a counter: how many references point at it. A name, a place in a list, an attribute and a running function call can all hold one. When the counter reaches zero, the object is freed **at once**.

```python
class Report:
    def __init__(self, name):
        self.name = name

    def __del__(self):
        print("freed", self.name)


first = Report("A")
second = first
del first
print("one name is gone")
second = Report("B")
print("the name moved")
del second
```

Output:
```text
one name is gone
freed A
the name moved
freed B
```

`del first` removes a **name**, not an object. The report A lives as long as `second` points at it. `__del__` runs when an object is freed. Use it only for such experiments: it is not certain when, or in some cases if, it runs. For cleanup, use a `with` statement.

Other implementations, such as PyPy, do not count references and free objects later. That is one more reason to close files with `with`.

### Cycles

Counting has one weak point. If two objects point at each other, their counters never reach zero.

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
print("still there:", watch() is not None)
gc.collect()
print("still there:", watch() is not None)
```

Output:
```text
still there: True
still there: False
```

For this case CPython has a second cleaner, the **garbage collector**, in the module `gc`. From time to time it looks at container objects and finds groups that only refer to each other. To save work, it checks new objects often and old ones rarely, because most objects die young. The example switches it off, so that nothing happens before we ask.

A **weak reference** points at an object without counting. `watch()` gives the object, or `None` if it is gone. `weakref.WeakValueDictionary` is a cache that does not keep its values alive. A child that knows its parent through a weak reference makes no cycle.

### When memory only grows

A "memory leak" in Python is nearly always an object that somebody still holds. The collector is innocent. The usual suspects are:

- a dict or list at the top of a module that is used as a cache and has no limit
- `functools.cache` on a function with many different arguments, or on a method, where it holds `self`
- a list of callbacks or listeners from which nothing is ever removed
- a closure or a task that holds a large object
- an exception that is stored, because its traceback holds all local names of the calls

To find it, take two pictures with `tracemalloc` and compare them.

```python
import tracemalloc

cache = {}


def handle(request_id):
    cache[request_id] = "x" * 10_000
    return len(cache[request_id])


tracemalloc.start()
before = tracemalloc.take_snapshot()
for request_id in range(200):
    handle(request_id)
after = tracemalloc.take_snapshot()
top = after.compare_to(before, "lineno")[0]
print("line", top.traceback[0].lineno, "| over 1 MB:", top.size_diff > 1_000_000)
```

Output:
```text
line 7 | over 1 MB: True
```

The report points at the line where the memory was **created**. Then you ask who holds it. The function `gc.get_referrers(obj)` can help with that.

Also know that freed memory does not always return to the operating system. CPython keeps parts of it for later use. So the process may look large although the objects are gone. That is only a problem if it keeps growing.

### Using less

- Process data in a stream with generators, not in a list.
- An object normally keeps its attributes in a dict. A class with `__slots__ = ("x", "y")` has fixed places for them. That saves memory for each object, and it also refuses unknown attributes. It pays off with hundreds of thousands of objects. A dataclass does it with `slots=True`.
- For many numbers use `array.array` or NumPy, which store plain numbers and not one object for each.

`sys.getsizeof(x)` gives the size of the object alone. For a list, that is the row of references, without the items.

### Exercise

A web service keeps `sessions = {}` at the top of a module and adds an entry for each visitor. After a week it uses all the memory. Write a class `Sessions` that keeps at most `limit` entries and removes the one that was not used for the longest time. Reading counts as use.

### Solution

```python
from collections import OrderedDict


class Sessions:
    def __init__(self, limit):
        self.limit = limit
        self._items = OrderedDict()

    def get(self, key):
        if key not in self._items:
            return None
        self._items.move_to_end(key)
        return self._items[key]

    def put(self, key, value):
        self._items[key] = value
        self._items.move_to_end(key)
        if len(self._items) > self.limit:
            self._items.popitem(last=False)


sessions = Sessions(2)
sessions.put("a", 1)
sessions.put("b", 2)
sessions.get("a")
sessions.put("c", 3)
print(sessions.get("a"), sessions.get("b"), sessions.get("c"))
```

Output:
```text
1 None 3
```

This is an LRU cache, short for "least recently used". An `OrderedDict` keeps an order that you can change, so the oldest use is always at the front, and both operations take constant time.

### Key points

- CPython frees an object as soon as its reference count is zero.
- The garbage collector exists for cycles, which counting cannot find.
- `del` removes a name or an entry. The object goes only with its last reference.
- Growing memory usually means an unlimited cache, a list of listeners or another reference you forgot.
- `tracemalloc` shows where memory was created, and `__slots__` makes many small objects smaller.

### Questions

Question: How does Python manage memory?
Answer: CPython counts the references to each object and frees it when the count is zero. A garbage collector finds groups of objects that refer only to each other. Small objects come from an internal allocator that reuses memory, so the process does not always give it back to the system.

Question: Why does Python need a garbage collector if it counts references?
Answer: Objects in a cycle keep each other's count above zero even when the program cannot reach them. The collector looks for such groups and frees them. Without cycles, counting alone would be enough.

Question: Your service grows by 50 MB each hour. How do you find the reason?
Answer: I take tracemalloc snapshots some time apart and compare them, which shows the lines that created the growing memory. Then I look for who holds it: caches without a limit, lists of callbacks, stored exceptions, tasks. I add a limit or remove the reference and check that the curve is flat.

Question: What does __slots__ do, and when do you use it?
Answer: It replaces the attribute dict of each object by fixed places for the listed names. Objects get smaller, and other attributes are refused. I use it for classes with very many instances. For ordinary classes the gain is not worth the limits, for example with multiple inheritance.

## How lists, dicts and strings work inside
You know which operations are fast. This lesson shows why. If you can explain it, you do not have to learn a table by heart, and it is a favorite subject in senior interviews. The details belong to CPython.

### Lists are arrays with room to grow

A list is one block of memory with **references** next to each other. The items live elsewhere. To find item 500, Python calculates "start plus 500 times 8 bytes" and is there at once.

When you append to a full block, CPython asks for a larger one and moves the references. If it did that for one more place each time, a million appends would be terribly slow. So it takes some spare places, and the more items there are, the more.

```python
import sys

items, sizes = [], []
for number in range(1000):
    items.append(number)
    size = sys.getsizeof(items)
    if not sizes or size != sizes[-1]:
        sizes.append(size)
print("appends:", len(items), "| new blocks under 40:", len(sizes) < 40)
```

Output:
```text
appends: 1000 | new blocks under 40: True
```

A single append is sometimes expensive, but on average it is constant. This is called **amortized** constant time. `insert(0, x)` has no such trick: all references must move by one place each time.

`sort` looks for runs that are already in order and merges them. So sorting a nearly sorted list is close to linear, and the order of equal items is kept.

### Dicts are hash tables

A dict has a table with places. To store a key:

1. Python calculates `hash(key)`, a whole number.
2. It takes some bits of it to choose a place.
3. If the place is empty, the entry goes there.
4. If another key is there, this is a **collision**. A fixed rule gives the next place to try.

A lookup follows the same path and compares the stored hash and then the key with `==`. The table always keeps some places empty, and it grows when it gets too full. So there are few collisions, and a lookup takes constant time **on average**.

The worst case is linear: when all keys fall on the same path. You can cause it with a bad hash.

```python
class Bad:
    compared = 0

    def __init__(self, value):
        self.value = value

    def __hash__(self):
        return 1

    def __eq__(self, other):
        Bad.compared += 1
        return self.value == other.value


table = {Bad(n): n for n in range(100)}
Bad.compared = 0
print(table[Bad(99)], Bad.compared)
```

Output:
```text
99 100
```

One lookup needed 100 comparisons, the same as a list. With a good hash it is one.

An attacker could send many texts with the same hash to make a server slow. For this reason the hash of a `str` is different in each run of Python. This is also why a set of strings may print in another order each time. Never store `hash(text)` in a file or a database. Use `hashlib` for that.

Dicts keep the order of insertion, because the entries stand in a separate row, one after another, and the table holds only their positions. This layout also saves memory.

A set works in the same way without values, but it does not keep the order.

### Strings choose their width

A string is an array of characters with a fixed width: 1, 2 or 4 bytes for each. CPython looks at the widest character and chooses the smallest width that fits. So `text[500]` is a direct jump, and plain English text needs one byte for each letter. One emoji in a long text makes the whole string use four bytes each.

A string stores its hash after the first calculation. That is safe because it cannot change, and it makes repeated dict lookups fast.

### Objects that are shared

CPython creates small ints once and uses them everywhere. For many versions the range has been -5 to 256. Many short strings that look like names are also stored once, which is called **interning**.

```python
a, b = int("100"), int("100")
c, d = int("90000"), int("90000")
print(a is b, c is d, c == d)
```

Output:
```text
True False True
```

So `is` seems to work for small numbers and then fails for larger ones. These rules are a detail of the implementation. Compare values with `==`.

### What follows for your code

| Fact inside | Consequence |
|---|---|
| list is a block of references | fast by position, slow at the front |
| spare places in a list | `append` is constant on average |
| dict and set find by hash | keys must not change, equal means equal hash |
| tables keep empty places | a dict needs more memory than a list |
| strings cannot change | join pieces, do not add in a loop |

### Exercise

Build a tiny hash table to show the idea. Write a class `Table` with 8 lists as places. `put(key, value)` replaces the value of an existing key or adds an entry, and `get(key)` returns the value or `None`. Use `hash(key) % 8` for the place, and int keys, so that the result is always the same.

### Solution

```python
class Table:
    def __init__(self):
        self._places = [[] for _ in range(8)]

    def put(self, key, value):
        place = self._places[hash(key) % 8]
        for entry in place:
            if entry[0] == key:
                entry[1] = value
                return
        place.append([key, value])

    def get(self, key):
        for stored, value in self._places[hash(key) % 8]:
            if stored == key:
                return value
        return None


table = Table()
table.put(3, "tea")
table.put(11, "milk")
table.put(3, "rice")
print(table.get(3), table.get(11), table.get(19))
print(table._places[3])
```

Output:
```text
rice milk None
[[3, 'rice'], [11, 'milk']]
```

3, 11 and 19 all belong to place 3, so the key itself must be stored and compared. This version keeps colliding entries in a list. CPython puts them in other places of the same table. A real table also has to grow.

### Key points

- A list is an array of references with spare places, so `append` is constant on average.
- A dict goes from the hash to a place, and then checks with `==`. It is constant on average and linear in the worst case.
- The hash of a string changes with each run, so never store it or rely on the order of a set.
- Small ints and some strings are shared objects, which makes `is` look right by accident.

### Questions

Question: How does a Python dict find a value so quickly?
Answer: It calculates the hash of the key and uses part of it as a position in a table. It compares the key there, and in case of a collision it tries the next places by a fixed rule. The table is kept partly empty, so on average only one or two places are checked.

Question: Is list.append O(1)?
Answer: Yes, on average. Usually there is a spare place. When the block is full, all references are moved to a larger one, which is linear, but this happens more and more rarely as the list grows. Spread over all appends, the cost is constant.

Question: What is the worst case for a dict lookup, and when does it happen?
Answer: It is linear, when many keys fall on the same path, for example with a class whose __hash__ returns a constant. For strings, Python uses a random seed for each run, so an attacker cannot easily prepare such keys.

Question: Why does a is b give True for 100 and False for 90000 in some programs?
Answer: CPython keeps one shared object for each small int, traditionally from -5 to 256. Other ints are usually new objects. It is an optimization and not a rule of the language, so values must be compared with ==.

## From source code to bytecode
Is Python compiled or interpreted? Both. This lesson follows a line of code from the text to the result, and it explains several effects that you have already seen.

### The steps

1. The source text is cut into tokens and turned into a tree that shows its structure, the **AST**.
2. The compiler turns the tree into **bytecode**: simple instructions for an imaginary machine. They are stored in a **code object**.
3. The interpreter reads the instructions one after another and carries them out.

All of the file is compiled before the first line runs. That is why a `SyntaxError` on the last line stops the program at the start.

For imported modules, the bytecode is saved in the folder `__pycache__` in files such as `money.cpython-313.pyc`. The next start skips the compiling, if the source has not changed. This makes the start faster, not the program. You can delete the folder at any time, and it does not belong in git.

### Looking at bytecode

The module `dis` shows it. For `def add(a, b): return a + b`, Python 3.13 gives nearly this:

```text
  LOAD_FAST_LOAD_FAST      (a, b)
  BINARY_OP                0 (+)
  RETURN_VALUE
```

The machine works with a **stack**, a pile of values. The first instruction puts `a` and `b` on the pile. `BINARY_OP` takes two values off, adds them, and puts the result on. `RETURN_VALUE` takes the top value and returns it. The instructions change from version to version, so never build a program that depends on them.

This small machine works in the same way.

```python
def run(code, names):
    stack = []
    for step, value in code:
        if step == "LOAD_CONST":
            stack.append(value)
        elif step == "LOAD_NAME":
            stack.append(names[value])
        elif step in ("ADD", "MULTIPLY"):
            right, left = stack.pop(), stack.pop()
            stack.append(left + right if step == "ADD" else left * right)
        print(f"{step:<11} {stack}")
    return stack.pop()


code = [
    ("LOAD_NAME", "price"),
    ("LOAD_NAME", "count"),
    ("MULTIPLY", None),
    ("LOAD_CONST", 5),
    ("ADD", None),
]
print(run(code, {"price": 20, "count": 3}))
```

Output:
```text
LOAD_NAME   [20]
LOAD_NAME   [20, 3]
MULTIPLY    [60]
LOAD_CONST  [60, 5]
ADD         [65]
65
```

This is `price * count + 5`. Each step looks simple, but the real interpreter must check the types for every `+`, find the right method and create a new object for the result. That is the main reason why Python loops are slower than loops in C.

### Local names are decided by the compiler

```python
def price(count):
    total = count * 2
    return total + TAX


TAX = 3
code = price.__code__
print(code.co_varnames, code.co_names, code.co_argcount)
print(price(5))
```

Output:
```text
('count', 'total') ('TAX',) 1
13
```

While compiling, Python sees that `total` is assigned in the function, so it is local. Local names get numbered places and are read very quickly. `TAX` is looked up by name when the line runs, first in the module and then in the built-in names. This explains two things: why a function may use a global name that is defined further down, and why an assignment anywhere in a function makes a name local everywhere in it, which leads to `UnboundLocalError`.

### Frames

Each call has a **frame**: its local names, its stack and the current position. Frames point to their caller, and that chain is what you see in a traceback. A generator keeps its frame when it pauses. That is how it can go on later with all its names.

### How Python got faster

Since Python 3.11 the interpreter **specializes**. It notices that a certain `+` always adds two ints and replaces the general instruction by one that is made for ints. If the types change, it goes back. So code that always uses the same types in one place runs faster. Since 3.13 there is also an experimental JIT, a compiler that makes machine code while the program runs. It is not something you should rely on yet.

PyPy, another implementation, has had such a compiler for a long time. It can be many times faster for long loops in pure Python, but it does not fit all packages with C code.

### What import does

`import shop` looks in `sys.modules` first. If the module is not there, Python searches the folders in `sys.path`, creates an empty module object, puts it into `sys.modules` and then runs the code of the file. Since the object is stored **before** its code is finished, a circular import sees a half-filled module.

### Exercise

Extend the small machine with `JUMP_IF_FALSE`, whose value is the position to go to, and write the code for `a if a else b` with the names `a` and `b`. Test it with `a = 0, b = 7` and `a = 4, b = 7`.

### Solution

```python
def run(code, names):
    stack, position = [], 0
    while position < len(code):
        step, value = code[position]
        position += 1
        if step == "LOAD_NAME":
            stack.append(names[value])
        elif step == "JUMP_IF_FALSE":
            if not stack.pop():
                position = value
        elif step == "RETURN":
            return stack.pop()


code = [
    ("LOAD_NAME", "a"),
    ("JUMP_IF_FALSE", 4),
    ("LOAD_NAME", "a"),
    ("RETURN", None),
    ("LOAD_NAME", "b"),
    ("RETURN", None),
]
print(run(code, {"a": 0, "b": 7}), run(code, {"a": 4, "b": 7}))
```

Output:
```text
7 4
```

A `for` loop is no longer enough, because the program can jump. A position that can be changed is all you need for `if`, `while` and `break`. The real bytecode does the same.

### Key points

- Python compiles source text to bytecode, and the interpreter runs the bytecode.
- `.pyc` files save compiling at the next start. They do not make the code itself faster.
- The compiler decides which names are local, and they are read faster than global ones.
- Each call has a frame, and a paused generator keeps its frame.
- Since 3.11 the interpreter adapts its instructions to the types that it sees.

### Questions

Question: Is Python compiled or interpreted?
Answer: Both. CPython compiles the source to bytecode, and then its interpreter runs that bytecode. The bytecode of imported modules is saved in __pycache__. It is not machine code, so the interpreter is still needed.

Question: What is a .pyc file, and does it make a program faster?
Answer: It holds the compiled bytecode of a module. It saves the compile step when the module is imported again, so the start is faster. The code runs at the same speed as without it.

Question: Why is a loop in Python slower than in C?
Answer: For each step the interpreter reads an instruction, checks the types of the objects, finds the right operation and often creates a new object. In C, the types are known in advance and the addition is one machine instruction. Libraries such as NumPy are fast because their loop runs in C.

Question: Why can a function use a global name that is defined below it in the file?
Answer: The body is only compiled when def runs, and global names are looked up when the line is executed. If the name exists by the time of the call, it works. If not, there is a NameError.

## Attribute lookup, descriptors and metaclasses
What happens when you write `order.total`? You know the simple answer: first the object, then the class. The full answer explains methods, `property`, `classmethod` and the field definitions of many frameworks.

### The full lookup

For `order.total`, Python does this:

1. It searches the class of `order` and its parents, in the order of the MRO, for `total`.
2. If it finds an object there that has `__get__` and also `__set__` or `__delete__`, it calls `__get__` and is done.
3. Otherwise it looks in the dict of the object itself, `order.__dict__`.
4. Otherwise it uses what it found in the class. If that has `__get__`, it is called.
5. If nothing was found, it calls `__getattr__`, if the class has one. Otherwise there is an `AttributeError`.

An object with `__get__` that lives in a class is called a **descriptor**. With `__set__` it is a **data descriptor**, and it wins over the dict of the object (step 2). Without `__set__` it is a non-data descriptor, and the dict of the object wins (step 3).

### Methods are descriptors

A function has a `__get__` method. Reading it through an object produces a bound method, which remembers the object.

```python
class Order:
    def total(self):
        return 40


order = Order()
plain = Order.__dict__["total"]
print(type(plain).__name__, type(order.total).__name__)
print(plain.__get__(order, Order)(), order.total())

order.total = lambda: 99
print(order.total())
```

Output:
```text
function method
40 40
99
```

This is where `self` comes from. The last lines show step 3: a function has no `__set__`, so an attribute of the object hides it. A `property` has `__set__`, so you cannot hide it that way.

### Writing a descriptor

One field with a rule is a job for `property`. When many fields share the rule, write it once as a descriptor.

```python
class Positive:
    def __set_name__(self, owner, name):
        self.name = name

    def __get__(self, instance, owner=None):
        if instance is None:
            return self
        return instance.__dict__[self.name]

    def __set__(self, instance, value):
        if value <= 0:
            raise ValueError(f"{self.name} must be positive")
        instance.__dict__[self.name] = value


class Item:
    price = Positive()
    count = Positive()

    def __init__(self, price, count):
        self.price = price
        self.count = count


item = Item(25, 2)
print(item.price * item.count)
try:
    item.count = 0
except ValueError as error:
    print(error)
```

Output:
```text
50
count must be positive
```

`__set_name__` is called when the class is created and tells the descriptor its name. The value is stored in the dict of each **object**. A common mistake is `self.value = value`: `self` is the descriptor, and there is only one for all items, so they would all share one value. `__get__` with `instance` equal to `None` happens for `Item.price`, and returning the descriptor itself is the custom.

Database libraries describe tables in this way: `name = Column(...)` in a class is a descriptor.

### __getattr__ and __getattribute__

`__getattr__` runs only when the normal search **failed**. It is good for passing calls on to another object. `__getattribute__` runs for **every** access and is rarely needed. If you read `self.x` inside it, it calls itself without end.

### Classes are objects too

A class is created while the program runs, when Python reaches the `class` line. It is an object, and its type is `type`. You can create a class by calling it.

```python
def hello(self):
    return f"hello from {self.name}"


Robot = type("Robot", (), {"name": "R1", "hello": hello})
print(Robot().hello(), type(Robot).__name__, type(Robot()).__name__)


class Plugin:
    known = {}

    def __init_subclass__(cls, *, code, **options):
        super().__init_subclass__(**options)
        Plugin.known[code] = cls


class CsvExport(Plugin, code="csv"):
    pass


class PdfExport(Plugin, code="pdf"):
    pass


print({code: cls.__name__ for code, cls in Plugin.known.items()})
```

Output:
```text
hello from R1 type Robot
{'csv': 'CsvExport', 'pdf': 'PdfExport'}
```

The class of a class is called a **metaclass**. By deriving from `type`, you can write your own and change how classes are made. You will almost never need to. `__init_subclass__`, shown here, runs whenever somebody derives from your class, and it covers most reasons: registering plugins or checking that a subclass has what it needs. A class decorator covers the rest. Two metaclasses in one family can also conflict, which makes them hard to combine.

### __new__ and __init__

`Item(25, 2)` runs two methods. `__new__` creates the object and returns it. `__init__` fills it. You need `__new__` for subclasses of types that cannot change, such as `tuple` or `str`, because in `__init__` it is too late, and sometimes to return an existing object.

### Exercise

Write a descriptor `Lazy` that wraps a method. At the first access it calculates the value and stores it in the object under the same name. Later accesses should not call the method again. Explain why no check "was it calculated?" is needed.

### Solution

```python
class Lazy:
    def __init__(self, function):
        self.function = function

    def __set_name__(self, owner, name):
        self.name = name

    def __get__(self, instance, owner=None):
        if instance is None:
            return self
        value = self.function(instance)
        instance.__dict__[self.name] = value
        return value


class Report:
    @Lazy
    def rows(self):
        print("loading")
        return [1, 2, 3]


report = Report()
print(report.rows)
print(report.rows)
```

Output:
```text
loading
[1, 2, 3]
[1, 2, 3]
```

`Lazy` has no `__set__`, so it is a non-data descriptor. After the first access, the dict of the object has an entry `rows`, and that entry wins. Python does not even ask the descriptor again. `functools.cached_property` works on the same idea.

### Key points

- Data descriptors in the class win over the object's dict, and the object's dict wins over everything else in the class.
- Functions are non-data descriptors, and their `__get__` creates bound methods.
- A descriptor object is shared by all instances, so store values in the instance.
- `__getattr__` runs only for missing attributes. `__getattribute__` runs for all.
- Prefer `__init_subclass__` or a class decorator to a metaclass.

### Questions

Question: What is a descriptor? Name some that you use every day.
Answer: It is an object in a class that defines __get__, __set__ or __delete__ and so controls access to an attribute. Functions, property, classmethod, staticmethod and cached_property are descriptors. So are the columns in many database libraries.

Question: Why can you hide a method by an attribute of the object, but not a property?
Answer: A function has only __get__, so it is a non-data descriptor, and the object's own dict is checked before it. A property also defines __set__, so it is a data descriptor and comes before the object's dict. Assigning to it calls the property and does not store a new attribute.

Question: What is a metaclass, and when do you need one?
Answer: It is the class of a class, normally type, and it controls how classes are created. I need one only in rare framework code. For registering or checking subclasses, __init_subclass__ or a class decorator is simpler.

Question: What is the difference between __new__ and __init__?
Answer: __new__ creates and returns the object, and __init__ receives the finished object and sets its attributes. I override __new__ when I subclass an immutable type such as tuple, or when the call may return an existing object.
