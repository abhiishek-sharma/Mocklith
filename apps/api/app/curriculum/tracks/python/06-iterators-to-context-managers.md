---
title: Iterators, generators, decorators and with
level: intermediate
---

## Iterables and iterators
A `for` loop works on lists, dicts, strings, files and ranges. These types have nothing in common on the inside. What they share is a small agreement called the **iterator protocol**. When you know it, you can explain several strange effects, and you can make your own objects work in a loop.

Two words must be kept apart.

- An **iterable** is something you can loop over. It can give you an iterator. A list is an iterable.
- An **iterator** is the thing that moves. It knows the current position, gives the next value and says when there is nothing left.

Think of a list and a finger that points into it. The list is the iterable, and the finger is the iterator. Two loops over the same list use two fingers.

### What a for loop does

`iter(x)` asks an iterable for an iterator. `next(it)` asks the iterator for the next value. At the end, `next` raises `StopIteration`. A `for` loop does exactly these steps for you.

```python
colors = ["red", "blue"]

it = iter(colors)
print(next(it))
print(next(it))
print(next(it, "nothing left"))

it = iter(colors)
while True:
    try:
        color = next(it)
    except StopIteration:
        break
    print("loop:", color)
```

Output:
```text
red
blue
nothing left
loop: red
loop: blue
```

`next` with a second argument gives that value at the end and raises no error. `next((x for x in items if test(x)), None)` is a neat way to find the first match.

### Iterators are used up

An iterator goes only forward. When it has reached the end, it stays there. And calling `iter` on an iterator gives back the same object, not a fresh one.

```python
numbers = [1, 2, 3]
squares = map(lambda n: n * n, numbers)
print(sum(squares), sum(squares))

pairs = zip("ab", numbers)
print(("a", 1) in pairs)
print(list(pairs))
```

Output:
```text
14 0
True
[('b', 2)]
```

The first line shows the classic bug. `map` gives an iterator. The first `sum` uses it up, and the second one finds nothing and returns 0. No error warns you. `map`, `filter`, `zip`, `enumerate`, `reversed`, open files and generators all behave this way. Lists, tuples, dicts, sets, strings and ranges do not; they give a new iterator each time.

The second part shows a quieter version of the same bug. `in` has no other way to search an iterator than to take values from it until one fits. It took the pair with "a", so only the pair with "b" was left for `list`. Testing an iterator with `in` changes it. If you need the values twice, store them first: `pairs = list(zip("ab", numbers))`.

### Making your own iterable

A class becomes iterable with a method `__iter__` that returns an iterator. The iterator has `__next__` and also `__iter__`, which returns itself.

```python
class Countdown:
    def __init__(self, start):
        self.start = start

    def __iter__(self):
        return CountdownIterator(self.start)


class CountdownIterator:
    def __init__(self, current):
        self.current = current

    def __iter__(self):
        return self

    def __next__(self):
        if self.current == 0:
            raise StopIteration
        self.current -= 1
        return self.current + 1


launch = Countdown(3)
print(list(launch), list(launch))
print(max(launch), 2 in launch)
```

Output:
```text
[3, 2, 1] [3, 2, 1]
3 True
```

Everything that accepts an iterable now works: `list`, `max`, `in`, unpacking and `for`. Because `Countdown` creates a new iterator each time, you can loop over it twice. If the class were its own iterator, with the position stored in it, two nested loops would disturb each other.

The next lesson shows that a generator does all of this in four lines. You rarely write `__next__` by hand, but interviews ask for it, because it shows that you know what happens.

### Exercise

Write `first_and_rest(items)`. It works with any iterable, also with one that can be used only once. It returns the first value and a list of the others. For an empty input it returns `(None, [])`.

### Solution

```python
def first_and_rest(items):
    it = iter(items)
    first = next(it, None)
    return first, list(it)


print(first_and_rest("abc"))
print(first_and_rest(n * n for n in range(4)))
print(first_and_rest([]))
```

Output:
```text
('a', ['b', 'c'])
(0, [1, 4, 9])
(None, [])
```

`items[0]` and `items[1:]` would fail for a generator, which has no positions. With `iter` and `next`, the function needs only the smallest promise.

### Key points

- An iterable gives an iterator through `iter`. An iterator gives values through `next` and ends with `StopIteration`.
- An iterator can be used only once, and a second loop over it silently finds nothing.
- `map`, `filter`, `zip`, `enumerate`, files and generators are iterators.
- An iterable that creates a new iterator in `__iter__` can be looped over many times.

### Questions

Question: What is the difference between an iterable and an iterator?
Answer: An iterable can produce an iterator with iter, for example a list. An iterator holds a position, gives the next value with next, and raises StopIteration at the end. Every iterator is also iterable, because its __iter__ returns itself, but it can be used only once.

Question: What does Python do when it runs for x in items?
Answer: It calls iter(items) to get an iterator. Then it calls next on it again and again, assigns each value to x and runs the body. When next raises StopIteration, the loop ends without showing an error.

Question: sum(data) gives the right number, and a second sum(data) gives 0. What is data?
Answer: It is an iterator, for example the result of map, zip or a generator. The first sum used it up. If I need the values more than once, I store them in a list or create a new iterator.

Question: Why should a collection class not be its own iterator?
Answer: Then the position is stored in the collection itself. Two loops at the same time would share it and skip values, and a second loop would find it at the end. __iter__ should return a new iterator each time.

## Generators and lazy pipelines
You want to go through a log file of 30 GB and count the errors. If a function returns a list of all lines, the memory is gone. A **generator** gives one value, waits, and gives the next one when it is asked. Only one line is in memory at a time.

### yield

A function that contains `yield` is a generator function. Calling it does not run its body. It returns a generator object, which is an iterator.

```python
def countdown(n):
    print("started")
    while n > 0:
        yield n
        n -= 1
    print("finished")


numbers = countdown(2)
print("created")
print(next(numbers))
print(list(numbers))
print(list(numbers))
```

Output:
```text
created
started
2
finished
[1]
[]
```

Follow the order of the lines. "created" comes first, since the call ran nothing. `next` runs the body up to the first `yield`, hands out 2 and **pauses** there. All local names keep their values. The next request goes on right after the `yield`. When the function ends, the iterator is finished, and it cannot be started again.

This also explains a subtle bug: a check at the start of a generator function, such as `if n < 0: raise ValueError`, does not run at the call but only at the first `next`. If you want the error at once, do the check in a normal function that then returns the generator.

### Pipelines

Generators can be connected. Each stage takes an iterable and yields values to the next one, like the pipes of a shell.

```python
def parse(lines):
    for line in lines:
        level, _, message = line.partition(" ")
        yield level, message


def only(records, wanted):
    for level, message in records:
        if level == wanted:
            yield message


log = ["INFO start", "ERROR disk full", "INFO save", "ERROR no network"]
errors = only(parse(log), "ERROR")
print(next(errors))
print(list(errors))
```

Output:
```text
disk full
['no network']
```

With `log = open("app.log")`, the same code works on a file of any size. No stage stores the data. Each line travels through all stages before the next line is read. Such code is **lazy**: work is done only when somebody asks for a result.

`yield from other` gives out every value of another iterable. It is short for a loop with `yield`, and it helps with nested data.

```python
def flatten(data):
    for item in data:
        if isinstance(item, list):
            yield from flatten(item)
        else:
            yield item


print(list(flatten([1, [2, [3, 4]], 5])))
```

Output:
```text
[1, 2, 3, 4, 5]
```

### The itertools module

`itertools` holds fast, lazy building blocks. These are worth knowing by name.

| Function | What it gives |
|---|---|
| `islice(it, 5)` | the first 5 values, also from an endless iterator |
| `chain(a, b)` | all of `a`, then all of `b` |
| `count(1)`, `cycle("ab")`, `repeat(x, 3)` | endless or repeated values |
| `takewhile(test, it)` | values until the test fails once |
| `groupby(it, key)` | groups of **neighbors** with the same key |
| `batched(it, 3)` | tuples of 3, since Python 3.12 |
| `pairwise(it)` | neighbors as pairs: (a, b), (b, c) |
| `accumulate(it)` | running totals |
| `product`, `permutations`, `combinations` | all arrangements |

```python
from itertools import accumulate, count, groupby, islice, pairwise

print(list(islice(count(10, 5), 4)))
print(list(accumulate([5, 3, 2])))
print([b - a for a, b in pairwise([3, 8, 9, 15])])
words = ["ant", "bee", "asp", "axe"]
print([(k, list(g)) for k, g in groupby(words, key=lambda w: w[0])])
print([(k, len(list(g))) for k, g in groupby(sorted(words), key=lambda w: w[0])])
```

Output:
```text
[10, 15, 20, 25]
[5, 8, 10]
[5, 1, 6]
[('a', ['ant']), ('b', ['bee']), ('a', ['asp', 'axe'])]
[('a', 3), ('b', 1)]
```

`groupby` starts a new group whenever the key changes. So "a" appears twice in the fourth line. Sort by the same key first if you want each key once.

### When a list is better

Use a list when you need the length, positions, or several passes, or when the data is small. A generator holds little memory but gives you only one pass, and an error inside it appears far away, where the values are used.

### Exercise

Write a generator `moving_average(numbers, size)`. It yields the average of each group of `size` neighbors. `list(moving_average([3, 5, 7, 9], 2))` is `[4.0, 6.0, 8.0]`. It must work with any iterable and keep only `size` numbers.

### Solution

```python
from collections import deque


def moving_average(numbers, size):
    window = deque(maxlen=size)
    for number in numbers:
        window.append(number)
        if len(window) == size:
            yield sum(window) / size


print(list(moving_average([3, 5, 7, 9], 2)))
print(list(moving_average(iter([1, 2]), 3)))
```

Output:
```text
[4.0, 6.0, 8.0]
[]
```

A `deque` with `maxlen` drops the oldest value by itself. For a very large window, keep a running total instead of calling `sum` each time.

### Key points

- Calling a generator function runs nothing. The body starts at the first `next`.
- `yield` hands out a value and pauses with all local names kept.
- A pipeline of generators handles data larger than memory, one item at a time.
- `groupby` groups only neighbors, so sort by the same key first.
- A generator can be used once. Use a list when you need several passes or the length.

### Questions

Question: What happens when you call a function that contains yield?
Answer: Nothing in the body runs. The call returns a generator object. The body runs up to the first yield when next is called or a loop starts, then it pauses, and it continues from there at the next request.

Question: How does a generator save memory?
Answer: It produces one value at a time and keeps only its local names between two values. A list holds all values at once. So a chain of generators can process a file that is larger than the memory, as long as no stage collects everything.

Question: What does yield from do?
Answer: It yields every value of another iterable, so I do not write a loop for it. With a generator it also passes on values from send and exceptions, and it gives the return value of the inner generator. It is most often used for recursion and for splitting a generator into parts.

Question: groupby gives the same key several times. Why?
Answer: groupby compares only neighbors and starts a new group each time the key changes. The input was not sorted by that key. I sort first, or I collect the groups in a defaultdict(list), which needs no sorting.

## Decorators
Suppose that you want to know how often ten functions are called. You could add the same line to all ten. Later you want it gone, and you edit ten functions again. A **decorator** adds behavior around a function without touching its body.

You have seen that functions are objects and that an inner function remembers the names around it. A decorator uses both. It is a function that takes a function and returns a new one.

```python
from functools import wraps


def log_calls(func):
    @wraps(func)
    def wrapper(*args, **kwargs):
        print("calling", func.__name__, args)
        result = func(*args, **kwargs)
        print("result", result)
        return result

    return wrapper


@log_calls
def add(a, b):
    return a + b


add(2, 3)
print(add.__name__)
```

Output:
```text
calling add (2, 3)
result 5
add
```

`@log_calls` above `def add` means `add = log_calls(add)`. So after the definition, the name `add` stands for `wrapper`. When you call `add(2, 3)`:

1. `wrapper` receives the arguments. `*args` and `**kwargs` accept anything.
2. It prints, and calls the original function, which it remembers as `func`.
3. It prints again and **returns the result**. Forgetting this `return` is the most common mistake, and then every decorated function gives `None`.

`log_calls` itself runs once, when the function is defined. `wrapper` runs at every call.

`@wraps(func)` copies the name, the docstring and other details of `func` to the wrapper. Without it, `add.__name__` would be "wrapper", which confuses logs, documentation and test tools.

### A decorator with arguments

`@retry(times=3)` needs one more level. `retry(times=3)` is called first and must **return** a decorator.

```python
from functools import wraps


def retry(times):
    def decorate(func):
        @wraps(func)
        def wrapper(*args, **kwargs):
            for attempt in range(1, times + 1):
                try:
                    return func(*args, **kwargs)
                except ConnectionError as error:
                    print("attempt", attempt, "failed:", error)
                    if attempt == times:
                        raise

        return wrapper

    return decorate


answers = iter([ConnectionError("busy"), ConnectionError("busy"), "ok"])


@retry(times=3)
def ask():
    answer = next(answers)
    if isinstance(answer, Exception):
        raise answer
    return answer


print(ask())
```

Output:
```text
attempt 1 failed: busy
attempt 2 failed: busy
ok
```

Three levels, each with one job: `retry` takes the settings, `decorate` takes the function, `wrapper` takes the arguments of the call. Real code also waits a little longer before each new attempt, and it repeats only actions that are safe to do twice.

### Several decorators

They are applied from the bottom to the top. With `@a` above `@b`, the result is `a(b(func))`. So the outer one, `a`, sees the call first. The order matters: a permission check should stand above a cache, or a stored answer could go to a user who has no right to see it.

### Ready-made decorators

- `functools.lru_cache(maxsize=128)` and `functools.cache` remember results by the arguments. The arguments must be hashable.
- `functools.singledispatch` chooses a version of a function by the type of the first argument.
- `property`, `classmethod`, `staticmethod` and `dataclass` are decorators too. Web frameworks use them to connect a function to an address.

```python
from functools import cache

calls = 0


@cache
def stairs(n):
    global calls
    calls += 1
    return 1 if n < 2 else stairs(n - 1) + stairs(n - 2)


print(stairs(50), calls)
print(stairs.cache_info().hits)
```

Output:
```text
20365011074 51
48
```

`stairs(n)` counts the ways to climb `n` steps when you take one or two at a time. Without the cache it would need billions of calls. With it, each value is calculated once.

`cache` never forgets, so memory grows with every new argument. In a server, use `lru_cache` with a limit. Do not cache functions whose answer changes over time, and do not put it on methods without thought: the cache keeps `self` alive.

### Exercise

Write a decorator `once`. The decorated function runs only at the first call. Later calls return the first result without running the body. Keep the name of the function.

### Solution

```python
from functools import wraps


def once(func):
    done = False
    result = None

    @wraps(func)
    def wrapper(*args, **kwargs):
        nonlocal done, result
        if not done:
            result = func(*args, **kwargs)
            done = True
        return result

    return wrapper


@once
def load_settings():
    print("loading")
    return {"color": "blue"}


load_settings()
print(load_settings(), load_settings.__name__)
```

Output:
```text
loading
{'color': 'blue'} load_settings
```

`done` is needed because the function may return `None`. `done` is set only after success, so a failed first call can be tried again.

### Key points

- `@deco` above `def f` means `f = deco(f)`, and it happens once, at definition.
- The wrapper takes `*args, **kwargs`, calls the function and returns its result.
- Use `functools.wraps`, so that the name and docstring stay.
- A decorator with arguments is a function that returns a decorator, so it has three levels.
- `lru_cache` stores results by arguments. Set a limit in programs that run for a long time.

### Questions

Question: What is a decorator, and what does the @ line do?
Answer: A decorator is a callable that takes a function and returns a replacement, usually a wrapper that adds behavior. @log above def f is the same as f = log(f), and it runs once when f is defined.

Question: Why do you use functools.wraps?
Answer: The wrapper replaces the function, so without wraps the name, docstring and signature seen by tools would be those of the wrapper. wraps copies the details and sets __wrapped__ to the original, so logs, help and test tools keep working.

Question: How do you write a decorator that takes an argument, such as @retry(times=3)?
Answer: retry(times=3) is an ordinary call whose result is used as the decorator. So I write three nested functions: the outer one takes the settings, the middle one takes the function, and the inner one takes the arguments of each call.

Question: What are the risks of putting functools.cache on a function in a server?
Answer: It has no size limit, so memory grows with each new combination of arguments. It also returns old answers when the real data has changed, and all users share it. I use lru_cache with maxsize or a cache with a time limit, and only for results that depend on nothing but the arguments.

## Context managers and the with statement
Some things must be given back: files must be closed, locks released, database changes saved or undone. If an error happens in between, the code that gives them back may never run. `try` and `finally` solve it, but everyone who uses the resource has to remember them. A **context manager** puts the setup and the cleanup into one object, and `with` runs both.

```python
class Section:
    def __init__(self, name):
        self.name = name

    def __enter__(self):
        print("open", self.name)
        return self.name.upper()

    def __exit__(self, kind, error, traceback):
        print("close", self.name, "|", kind.__name__ if kind else "no error")
        return False


with Section("db") as value:
    print("inside", value)
try:
    with Section("file"):
        raise ValueError("bad data")
except ValueError as error:
    print("caught", error)
```

Output:
```text
open db
inside DB
close db | no error
open file
close file | ValueError
caught bad data
```

`with` calls `__enter__`, and what it returns goes to the name after `as`. When the block ends, `__exit__` runs, in every case: at the normal end, after `return` or `break`, and after an exception.

`__exit__` gets three arguments about the exception, or three times `None`. If it returns a true value, the exception is swallowed. That is rarely what you want, so return `False` or nothing. Note that `as value` is what `__enter__` returned, and not always the manager itself. For a file they are the same object.

### The easy way

`contextlib.contextmanager` turns a generator with one `yield` into a context manager. The part before `yield` is the setup, the yielded value goes to `as`, and the part after it is the cleanup.

```python
from contextlib import contextmanager


@contextmanager
def changed(settings, **values):
    old = dict(settings)
    settings.update(values)
    try:
        yield settings
    finally:
        settings.clear()
        settings.update(old)


settings = {"debug": False, "limit": 10}
with changed(settings, debug=True) as current:
    print(current)
print(settings)
```

Output:
```text
{'debug': True, 'limit': 10}
{'debug': False, 'limit': 10}
```

The `try` and `finally` are not decoration. If the block raises, the exception appears **at the yield line**. Without `finally`, the function would stop there and the old settings would never come back.

### A transaction

A typical use in real programs is "all or nothing": save when the block succeeds, undo when it fails.

```python
from contextlib import contextmanager


@contextmanager
def transaction(accounts):
    draft = dict(accounts)
    yield draft
    accounts.update(draft)


accounts = {"Mina": 100, "Omar": 20}
with transaction(accounts) as draft:
    draft["Mina"] -= 30
    draft["Omar"] += 30
print(accounts)
try:
    with transaction(accounts) as draft:
        draft["Mina"] -= 500
        if draft["Mina"] < 0:
            raise ValueError("not enough money")
except ValueError as error:
    print(error, accounts)
```

Output:
```text
{'Mina': 70, 'Omar': 50}
not enough money {'Mina': 70, 'Omar': 50}
```

Here there is no `finally`, and that is on purpose. If the block fails, the line after `yield` must not run, so the draft is thrown away.

### Useful managers in the library

- `open(...)` closes files, and `threading.Lock()` releases itself.
- `tempfile.TemporaryDirectory()` makes a folder and deletes it at the end.
- `contextlib.suppress(FileNotFoundError)` ignores one kind of error in a small block.
- `contextlib.redirect_stdout(buffer)` catches what is printed.
- `contextlib.closing(thing)` calls `thing.close()` for objects without their own support.

Be careful with `sqlite3`: `with connection:` commits or rolls back, but it does **not** close the connection.

You can write several managers in one line, `with a() as x, b() as y:`. They are closed in the opposite order. For async code there is `async with`, which can wait during setup and cleanup.

### Exercise

Write a context manager `collect_errors(errors, *types)`. If the block raises one of the given types, its text is added to the list `errors`, and the program goes on. Other exceptions continue upwards.

### Solution

```python
from contextlib import contextmanager


@contextmanager
def collect_errors(errors, *types):
    try:
        yield
    except types as error:
        errors.append(f"{type(error).__name__}: {error}")


errors = []
for text in ["4", "x", "7"]:
    with collect_errors(errors, ValueError):
        print(int(text) * 2)
print(errors)
```

Output:
```text
8
14
["ValueError: invalid literal for int() with base 10: 'x'"]
```

Catching the exception at the `yield` and not raising it again swallows it, like a true value from `__exit__`. `except` accepts a tuple of types, and `types` is one.

### Key points

- `with` guarantees that `__exit__` runs, whatever ends the block.
- The value after `as` is what `__enter__` returns, or what a generator yields.
- With `contextmanager`, put the `yield` in `try` and `finally` when cleanup must always happen.
- `__exit__` swallows the exception only if it returns a true value.
- `with connection:` in `sqlite3` ends a transaction and does not close the connection.

### Questions

Question: What does the with statement guarantee?
Answer: It calls __enter__ at the start, and it calls __exit__ when the block is left in any way: at the end, by return, by break or by an exception. So cleanup is not forgotten.

Question: How do you write a context manager without a class?
Answer: I write a generator function with one yield and put contextlib.contextmanager above it. Code before the yield is setup and code after it is cleanup. I put the yield inside try and finally if the cleanup must run after an error too.

Question: How can a context manager suppress an exception, and should it?
Answer: __exit__ returns a true value, or the generator version catches the exception at the yield. It should do this only when that is its clear purpose, like contextlib.suppress. Otherwise errors disappear and are hard to find.

Question: What is the as value in with open(path) as f?
Answer: It is the return value of __enter__. For a file, that is the file object itself. For other managers it can be something else, for example a connection or a temporary path.
