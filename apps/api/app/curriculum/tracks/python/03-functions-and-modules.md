---
title: Functions, objects and modules
level: basic
---

## Writing your own functions
When you copy the same five lines to a third place, every later change must be made three times, and one place will be forgotten. A **function** gives these lines a name, so that they exist once and can be used anywhere.

```python
def price_with_tax(price, percent):
    """Return the price with tax added, in whole cents."""
    tax = price * percent // 100
    return price + tax


total = price_with_tax(1000, 18)
print(total)
print(price_with_tax(250, 18))
```

Output:
```text
1180
295
```

`def` creates the function and gives it a name. The names in parentheses are **parameters**. The indented body does not run yet. It runs when you **call** the function, and the values that you pass, 1000 and 18, are the **arguments**.

The text in triple quotes is a **docstring**. It is not a comment: Python stores it, and `help(price_with_tax)` shows it. Write what the function gives back and what the caller must know. How it works belongs in the code.

### Return is not print

`return` ends the function and hands a value to the caller. `print` only shows text on the screen. A function that prints its result cannot be used in a calculation.

A function without a `return` gives back `None`. This is a typical bug: one branch forgets to return.

```python
def shipping(weight):
    if weight <= 5:
        return 4
    if weight <= 20:
        return 9


print(shipping(3), shipping(12), shipping(40))
```

Output:
```text
4 9 None
```

Nothing failed at the moment of the mistake. The `None` will cause an error later, in another place, when somebody adds it to a price. Decide what 40 kilos means: another price, or an error that you raise.

### Leaving early

Handle the special cases first and return at once. Then the main work does not sit inside several levels of `if`. This style is called a **guard clause**.

```python
def average(numbers):
    if not numbers:
        return 0
    return sum(numbers) / len(numbers)


print(average([4, 8]), average([]))
```

Output:
```text
6.0 0
```

Without the guard, an empty list would cause a division by zero.

### Local names

Names that you assign inside a function are **local**. They are created when the call starts and disappear when it ends. Two functions can both use `total` and never disturb each other. A function can read names from the file around it, which are called **global** names, but an assignment inside the function makes a new local name.

```python
count = 10


def show():
    count = 3
    print("inside", count)


show()
print("outside", count)
```

Output:
```text
inside 3
outside 10
```

Python decides this for the whole function before it runs. If a function assigns to `count` anywhere, `count` is local everywhere in it. So a function with the line `count = count + 1` fails with an `UnboundLocalError`: it tries to read a local name that has no value yet. The statement `global count` would allow it to change the outer name, but do not make that a habit. A function that takes values as arguments and returns its result is easy to test and to reuse. A function that changes global names can surprise every other part of the program.

### Good functions

- One function does one thing, and the name says what: `load_orders`, `is_valid_email`.
- Keep calculating apart from input and output. A function that only calculates can be tested in one line.
- Many short functions are easier to read than one of two hundred lines, as long as each name is clear.

Two empty lines between functions, and four spaces inside them, are the common style. The style guide of Python is called PEP 8, and tools can apply it for you.

### Functions that call themselves

A function may call itself. This is **recursion**. It fits data that contains smaller copies of itself, such as folders in folders. Each call must work on a smaller part, and there must be a case that ends without another call.

Python stops at about 1000 nested calls with a `RecursionError`, and it never turns recursion into a loop for you. Use a loop for long chains.

### Exercise

Write `initials(name)`. It takes a full name and returns the first letters in capitals, each with a dot. `initials("mina rao patel")` gives `"M.R.P."`, and `initials("")` gives an empty string.

### Solution

```python
def initials(name):
    """Return the initials of a full name, such as "M.P."."""
    return "".join(part[0].upper() + "." for part in name.split())


print(initials("mina rao patel"))
print(repr(initials("")))
```

Output:
```text
M.R.P.
''
```

`split()` gives an empty list for an empty text, so no special case is needed. `repr` shows the text with its quotes, which makes an empty string visible.

### Key points

- `return` gives a value to the caller, and `print` only shows it.
- A function without a `return` on some path gives back `None` there.
- An assignment anywhere in a function makes the name local in the whole function.
- Pass values in and return results, instead of changing global names.
- Recursion needs a case that ends, and about 1000 nested calls is the default limit.

### Questions

Question: What does a Python function return if it has no return statement?
Answer: It returns None. The same happens when only some branches return a value and the call takes another path. That is a common source of errors that appear far from the real mistake.

Question: Why does count = count + 1 inside a function raise UnboundLocalError when count is a global name?
Answer: The assignment makes count a local name for the whole function. The right side then reads that local name before it has a value. The clean fix is to pass count as an argument and return the new value. The global statement also works, but it couples the function to outside state.

Question: What is a guard clause?
Answer: It is a test at the start of a function that handles a special or wrong case and returns or raises at once. The rest of the function can then assume good input and stays at one level of indentation.

Question: Does Python optimize recursion?
Answer: No. Every call uses a new frame, also when the recursive call is the last step, and there is a limit of about 1000 nested calls by default. For deep structures I write a loop with my own stack.

## Names point at objects
Most bugs that surprise new Python programmers come from one wrong picture. They think that a variable is a box with a value inside. In Python a variable is a **name** that points at an **object**. The object lives in memory on its own, and any number of names can point at it.

When you write `a = [1, 2]`, Python does two things. It creates a list object, and it makes the name `a` point at that object. When you then write `b = a`, no new list is created. The name `b` now points at the object that `a` points at.

```python
a = [1, 2]
b = a
b.append(3)
print(a)
print(a is b)
```

Output:
```text
[1, 2, 3]
True
```

The change was made through `b`, and you see it through `a`, because there is only one list. The operator `is` asks exactly this question: do these two names point at the same object?

### Changing an object and moving a name

Two actions look alike and do very different things.

- **Changing an object** (`b.append(3)`, `b[0] = 9`) edits the object itself. Every name that points at it sees the change.
- **Assigning to a name** (`b = [7]`) moves that one name to another object. Other names stay where they were.

```python
a = [1, 2]
b = a
b = b + [3]
print(a, b)

c = a
c += [4]
print(a, c)
```

Output:
```text
[1, 2] [1, 2, 3]
[1, 2, 4] [1, 2, 4]
```

`b + [3]` builds a new list, and the assignment moves `b` to it, so `a` keeps two items. With `c += [4]`, a list changes itself in place, so `a` sees the new item too. This difference is a favorite interview question.

### Mutable and immutable types

An object that can change after it was made is **mutable**. One that cannot is **immutable**.

| Mutable | Immutable |
|---|---|
| list, dict, set | int, float, bool, str |
| bytearray | tuple, frozenset, bytes |
| most objects of your own classes | None |

With an immutable object, sharing is harmless, because nobody can change it. When you write `n += 1`, Python makes a new number and moves the name `n` to it. Other names that pointed at the old number do not notice.

> A tuple cannot change which objects it holds, but an object inside it can still change. `t = ([], 1)` lets you run `t[0].append(5)`.

### What happens in a function call

A call works like assignment. The parameter becomes one more name for the object that you pass. So a function can change a list that belongs to its caller, but it cannot make the caller's name point somewhere else.

```python
def add_item(items):
    items.append("tea")


def replace_items(items):
    items = ["coffee"]


order = ["milk"]
add_item(order)
replace_items(order)
print(order)
```

Output:
```text
['milk', 'tea']
```

`replace_items` only moved its own local name. If a function should give back something new, return it, and let the caller assign it. If a function changes what it was given, say so in its name or its description, so that the caller is not surprised.

### Making a copy

When you need a separate list, ask for one. `items.copy()`, `list(items)` and `items[:]` all build a new list with the same items. This is a **shallow copy**: the list is new, but the items are shared. For nested data, `copy.deepcopy` also copies what is inside.

```python
import copy

board = [[0, 0], [0, 0]]
shallow = board.copy()
deep = copy.deepcopy(board)
board[0][0] = 5
print(shallow[0][0], deep[0][0])
```

Output:
```text
5 0
```

Use a deep copy only when you need it. It is slower, and it copies everything that can be reached from the object.

### Comparing with == and is

`==` asks whether two objects have equal values. `is` asks whether they are one object. Use `is` for `None`, as in `if result is None`, and `==` for everything else. Python reuses some small numbers and short strings, so `is` can look right with them by accident and then fail with larger values.

### Exercise

Write `with_discount(prices, percent)`. It takes a list of whole prices and returns a new list with each price lowered by that percent, rounded down. The caller's list must not change. `with_discount([100, 250], 10)` returns `[90, 225]`.

### Solution

```python
def with_discount(prices, percent):
    return [price * (100 - percent) // 100 for price in prices]


prices = [100, 250]
print(with_discount(prices, 10))
print(prices)
```

Output:
```text
[90, 225]
[100, 250]
```

The comprehension builds a new list, so there is nothing to copy. A version that loops and writes `prices[i] = ...` would change the caller's list.

### Key points

- A name points at an object, and assignment never copies the object.
- A change to a mutable object is seen through every name that points at it.
- A function receives another name for the same object, so it can change a list but not the caller's name.
- `copy()` copies one level, and `deepcopy()` copies everything inside.
- Use `==` for values and `is` for `None`.

### Questions

Question: What is the difference between `b = b + [3]` and `b += [3]` when b is a list that another name also points at?
Answer: `b + [3]` builds a new list and moves only the name b to it, so the other name keeps the old list. `b += [3]` extends the existing list in place, so the change is seen through both names.

Question: Does Python pass arguments by value or by reference?
Answer: Neither term fits exactly. The parameter becomes a new name for the same object. So changing a mutable argument is visible to the caller, but assigning to the parameter inside the function is not.

Question: You copied a list of lists with `.copy()`, and a change in the original still shows up in the copy. Why?
Answer: `.copy()` is shallow. The outer list is new, but both lists hold the same inner lists. Use `copy.deepcopy`, or build new inner lists, when the inner data must be separate.

Question: Why is `if x == None` worse than `if x is None`?
Answer: `==` can be redefined by a class, so it may return something unexpected, and it is slower. There is only one None object, so `is` is the exact check.

## Flexible parameters
Real functions have options. `print` accepts any number of values, and it takes `sep` and `end` if you want them. This lesson shows how to give your own functions the same freedom, and one trap that every interviewer knows.

### Positional and keyword arguments

A caller may pass arguments by **position**, in the order of the parameters, or by **keyword**, with the name. A **default** makes a parameter optional.

```python
def book(name, seats=1, meal="none"):
    return f"{name}: {seats} seats, meal {meal}"


print(book("Mina"))
print(book("Omar", 2))
print(book("Lena", meal="fish"))
```

Output:
```text
Mina: 1 seats, meal none
Omar: 2 seats, meal none
Lena: 1 seats, meal fish
```

Positional arguments come first, then keywords. Parameters with a default come after those without one. Keywords make a call readable: `connect("db", timeout=5)` tells more than `connect("db", 5)`.

### Default values are created once

Python works out a default value **one time**, when the `def` line runs, and not at each call. With `1` or `"none"` you never notice. With a list, all calls share the same list.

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

The second call of `add_bad` still sees the "a" from the first. The fix is always the same: use `None` as the default and build the new list inside the function. The same trap waits in `def log(time=datetime.now())`, where every call would get the time at which the program started.

### Any number of arguments

A parameter with one star collects the extra positional arguments in a tuple. A parameter with two stars collects the extra keyword arguments in a dict. The usual names are `args` and `kwargs`, but only the stars matter.

```python
def report(title, *values, **options):
    print(title, values, options)


report("sales", 4, 9, 2, unit="kg", color="red")
report("empty")

numbers = [3, 5]
settings = {"unit": "m"}
report("from data", *numbers, **settings)
```

Output:
```text
sales (4, 9, 2) {'unit': 'kg', 'color': 'red'}
empty () {}
from data (3, 5) {'unit': 'm'}
```

In a definition the stars **collect**. In a call they **spread**: `*numbers` passes each item as its own argument, and `**settings` passes each pair as a keyword. This is how one function passes everything on to another without knowing what it is, which you will see in decorators.

Do not use `**kwargs` only to save typing. If a caller writes `colour=` instead of `color=`, a normal parameter list raises a `TypeError` at once, but `**kwargs` accepts the wrong name silently.

### Keyword only and positional only

You can force how an argument is passed. Everything after a lone `*` must be given by keyword. Everything before a `/` must be given by position.

```python
def send(address, /, text, *, urgent=False, copies=1):
    mark = "!" if urgent else ""
    return f"{address}{mark} {text} x{copies}"


print(send("a@example.com", "hi", urgent=True))
try:
    send("a@example.com", "hi", True)
except TypeError as error:
    print(error)
```

Output:
```text
a@example.com! hi x1
send() takes 2 positional arguments but 3 were given
```

Keyword only is the more useful of the two. A bare `True` in a call tells the reader nothing, and with `*` the caller has to write `urgent=True`. It also lets you add or reorder options later without breaking callers. Positional only is for parameters whose name should not be part of the promise, so that you can rename them.

The full order in a definition is: positional only, `/`, normal, `*args` or `*`, keyword only, `**kwargs`.

### Exercise

Write `total(*prices, discount=0)`. It returns the sum of all prices, lowered by the discount in percent and rounded down to a whole number. `total(100, 50)` gives 150, `total(100, 50, discount=10)` gives 135, and `total()` gives 0. Then call it with the list `[20, 30]`.

### Solution

```python
def total(*prices, discount=0):
    return sum(prices) * (100 - discount) // 100


print(total(100, 50), total(100, 50, discount=10), total())
print(total(*[20, 30]))
```

Output:
```text
150 135 0
50
```

`discount` comes after `*prices`, so it can only be given by keyword. Without that, the last price could be taken for the discount.

### Key points

- A default value is created once, when the function is defined. Use `None` for a default list or dict.
- `*args` is a tuple of extra positional arguments, and `**kwargs` is a dict of extra keyword arguments.
- In a call, `*` and `**` spread a sequence or a dict into arguments.
- Parameters after a lone `*` must be passed by keyword, which makes calls clear.

### Questions

Question: What is wrong with def f(items=[])?
Answer: The list is created once, when the function is defined, and every call without that argument uses the same list. If the function changes it, the change stays for the next call. Use None as the default and create the list inside the function.

Question: What do *args and **kwargs do?
Answer: In a definition, *args collects extra positional arguments in a tuple and **kwargs collects extra keyword arguments in a dict. In a call, the same stars spread a sequence or a dict into separate arguments. They are most useful in wrappers that pass everything on.

Question: Why would you make a parameter keyword only?
Answer: To make calls readable and safe. A flag such as urgent=True is clear, while a bare True is not. It also lets me change the order of options or add new ones without breaking callers. I do it by putting the parameter after a lone star.

Question: A function has the default created=datetime.now(). What do users see?
Answer: Every record gets the same time, the moment when the module was loaded, because the default is worked out only once. The default should be None, and the function should call now inside its body.

## Functions as values, sorting and closures
In Python a function is an object, like a number or a list. You can give it a second name, put it in a dict, pass it to another function and return it from one. The rule to remember is the parentheses: `shout` is the function, and `shout()` calls it.

```python
def shout(text):
    return text.upper() + "!"


def whisper(text):
    return text.lower() + "..."


styles = {"loud": shout, "quiet": whisper}
print(styles["loud"]("Tea is ready"))
print([style("Hi") for style in styles.values()])
```

Output:
```text
TEA IS READY!
['HI!', 'hi...']
```

A dict of functions often replaces a long chain of `if` and `elif`. Adding a new case means adding one entry.

### Sorting by something

`sorted` and `list.sort` accept a **key function**. Python calls it once for each item and orders the items by the results. The items themselves are not changed.

```python
people = [("Mina", 31), ("Omar", 28), ("Lena", 31), ("Al", 40)]


def by_age(person):
    return person[1]


print(sorted(people, key=by_age))
print(sorted(people, key=lambda person: (-person[1], person[0])))
print(sorted(["pear", "Fig", "apple"], key=str.lower))
```

Output:
```text
[('Omar', 28), ('Mina', 31), ('Lena', 31), ('Al', 40)]
[('Al', 40), ('Lena', 31), ('Mina', 31), ('Omar', 28)]
['apple', 'Fig', 'pear']
```

A **lambda** is a function without a name, written in one expression. `lambda person: person[1]` does the same as `by_age`. It is good for a short key. When it needs more than one simple expression, write a `def`, because a name explains it and appears in error messages.

The second line sorts by two things: the oldest first, and the same age by name. The key is a tuple, and tuples compare from the left. The minus sign turns the order of the ages around. It works only for numbers. For text, sort twice, which is safe because Python's sort is **stable**: items with equal keys keep the order that they had. So sort by the less important thing first, and then by the more important one.

`min` and `max` take a key too. `functools.partial(int, base=2)` builds a new function with some arguments already filled in, here one that reads binary text. `map(func, items)` and `filter(func, items)` also exist, but a comprehension usually reads better.

### Functions that remember

A function defined inside another one can use the names of the outer function, even after the outer function has ended. Such a function, together with the names it remembers, is called a **closure**.

```python
def make_counter(start=0):
    count = start

    def step():
        nonlocal count
        count += 1
        return count

    return step


tickets = make_counter(100)
visits = make_counter()
print(tickets(), tickets(), visits())
```

Output:
```text
101 102 1
```

Each call of `make_counter` makes a new `count`, so the two counters do not share anything. `nonlocal` says that `count` belongs to the function around this one. Without it, `count += 1` would create a new local name and fail, just as with global names.

Python looks for a name in four places, in this order: **local**, the **enclosing** functions, **global** (the file), and the **built-in** names such as `len`. People call it the LEGB rule. It also explains a common accident: after `list = [1, 2]`, the name `list` in your file hides the built-in one, and `list("abc")` fails.

### A closure remembers the name, not the value

```python
late = [lambda: number for number in range(3)]
print([function() for function in late])

fixed = [lambda number=number: number for number in range(3)]
print([function() for function in fixed])
```

Output:
```text
[2, 2, 2]
[0, 1, 2]
```

All three functions in `late` refer to the same name `number`. When they are called, the loop is over and the name stands for 2. The second version stores the value at that moment as a default, and defaults are worked out when the function is created. This question is asked very often.

### Exercise

You have `files = [("b.txt", 300), ("a.txt", 300), ("c.txt", 900)]` with names and sizes. Sort them by size, the largest first, and by name when the sizes are equal. Then write `make_limit(limit)` that returns a function which says if a file is larger than the limit.

### Solution

```python
def make_limit(limit):
    def too_large(file):
        return file[1] > limit

    return too_large


files = [("b.txt", 300), ("a.txt", 300), ("c.txt", 900)]
print(sorted(files, key=lambda file: (-file[1], file[0])))
print([file[0] for file in files if make_limit(500)(file)])
```

Output:
```text
[('c.txt', 900), ('a.txt', 300), ('b.txt', 300)]
['c.txt']
```

`too_large` still knows its `limit` after `make_limit` has returned. In real code, call `make_limit(500)` once before the loop and give the result a name.

### Key points

- A function is an object. `f` is the function, and `f()` is its result.
- `sorted(items, key=...)` orders by what the key function returns, and a tuple sorts by several things.
- Python's sort is stable: equal items keep their order.
- A closure remembers the names around it, and `nonlocal` lets it assign to them.
- Functions made in a loop share the loop name. Bind the value with a default argument.

### Questions

Question: What does [f() for f in [lambda: i for i in range(3)]] give, and why?
Answer: It gives [2, 2, 2]. Each lambda looks up i when it is called, and at that time the loop has ended with i equal to 2. Writing lambda i=i: i stores the current value as a default and gives [0, 1, 2].

Question: How do you sort records by salary from high to low, and by name from A to Z when salaries are equal?
Answer: sorted(records, key=lambda r: (-r.salary, r.name)). The tuple compares the salary first and the name only for equal salaries. If the first field were text, I would sort by name first and then by the field with reverse=True, because the sort is stable.

Question: What is a closure?
Answer: It is a function that uses names from a function around it and keeps access to them after the outer function has returned. It is useful for counters, for functions with settings built in, and for decorators.

Question: In what order does Python look for a name?
Answer: First the local scope, then enclosing functions from the inside out, then the global scope of the module, and last the built-in names. If the name is in none of them, Python raises a NameError.

## Modules, packages and imports
A program that grows needs more than one file. Every Python file is a **module**, and other files can use what is in it. Suppose that `money.py` holds this:

```python
TAX = 18


def with_tax(price):
    return price * (100 + TAX) // 100
```

Another file in the same folder can use it in these ways.

```python
import money
import money as m
from money import with_tax

print(money.with_tax(100), m.TAX, with_tax(50))
```

`import money` runs the file `money.py` once, from top to bottom, and gives you a module object. You reach its names with a dot. `as` gives it a shorter name. `from money import with_tax` brings one name directly into your file. Prefer the first form when the module name helps the reader, as in `json.loads`.

Avoid `from money import *`. It brings in all public names, hides where they came from, and can replace names that you already have.

### A module runs only once

The first import runs the file and stores the module in `sys.modules`. Later imports, in any file, get the stored module and do not run the file again. This has two results. Slow work at the top of a module slows down the start of the program. And a name such as `money.TAX` is shared: if one file assigns to it, all files that read `money.TAX` see the change.

### The main guard

Often a file should be useful both as a program and as a module. Python sets the name `__name__` in every module. In the file that you started, it is `"__main__"`. In an imported file, it is the name of the module.

```python
def with_tax(price):
    return price * 118 // 100


def main():
    print(with_tax(200))


if __name__ == "__main__":
    main()
```

Output:
```text
236
```

When you run this file, `main` runs. When another file imports it, only the functions are defined and nothing is printed. Every script should end like this. Without the guard, a test that imports your file would start the whole program.

### Packages

A folder of modules is a **package**. An empty file named `__init__.py` marks it, and code in that file runs when the package is first imported.

```text
shop/
    __init__.py
    money.py
    orders/
        __init__.py
        store.py
```

`import shop.money` and `from shop.orders.store import save` use dots for the folders. Inside the package, `from ..money import with_tax` is a **relative import**: one dot means this package, and two dots mean the one above. Relative imports work only when the file is imported as part of the package. If you start `store.py` directly, you get "attempted relative import with no known parent package". Start it as a module instead: `python -m shop.orders.store`, from the folder that contains `shop`.

### Where Python looks

`import` searches the places in the list `sys.path`: first the folder of the started script (or the current folder with `-m`), then the standard library, then the installed packages. If it finds nothing, you get a `ModuleNotFoundError`. Check three things: the spelling, the folder you started from, and whether the package is installed for the same Python that runs your program. `python -m pip show name` tells you the last one.

### Circular imports

If `a.py` imports `b.py` and `b.py` imports `a.py`, one of them sees the other when it is only half finished. The error says "cannot import name ... from partially initialized module". The clean cure is to move the shared part to a third module that both import. If the import is needed only in one function, an import inside that function also works.

### A look at the standard library

Python comes with a large library. You will use these all the time.

| Module | Used for |
|---|---|
| `pathlib`, `shutil` | files and folders |
| `json`, `csv`, `sqlite3` | data formats and a small database |
| `datetime`, `zoneinfo` | dates, times and time zones |
| `collections`, `itertools`, `functools` | tools for data and functions |
| `re` | search in text with patterns |
| `os`, `sys` | environment variables, the running interpreter |
| `math`, `statistics`, `random` | numbers |
| `argparse`, `logging`, `subprocess` | command line, log messages, other programs |

Other packages come from the Python Package Index and are installed with `pip`. The chapter on testing and tools shows how.

### Exercise

You start a project with `app.py`, `prices.py` and `discounts.py`. `prices.py` needs `discount_for` from `discounts.py`, and `discounts.py` needs `BASE` from `prices.py`. Starting `app.py` fails with an `ImportError`. Say why, and change the layout so that it works.

### Solution

`app.py` imports `prices`, which starts to run and imports `discounts` on its first line. `discounts` then asks `prices` for `BASE`, but `prices` has not reached that line yet. Move `BASE` into a new file `settings.py`. Then `prices.py` imports from `discounts` and `settings`, and `discounts.py` imports only from `settings`. No module imports, directly or indirectly, itself.

### Key points

- Every file is a module, and it runs only at the first import.
- `if __name__ == "__main__":` keeps code from running when the file is imported.
- Start a file inside a package with `python -m package.module`.
- A circular import means that shared code should move to a third module.

### Questions

Question: What does if __name__ == "__main__" do?
Answer: Python sets __name__ to "__main__" only in the file that was started. So the block under this test runs when the file is executed as a program and not when it is imported. This lets tests and other modules import the functions without side effects.

Question: What happens when two files both import the same module?
Answer: The module runs once, at the first import, and is stored in sys.modules. The second import gets the same module object. So its global names are shared by the whole program.

Question: You see "cannot import name X from partially initialized module". What is the cause, and how do you fix it?
Answer: Two modules import each other, and one of them asks for a name before the other has finished running. The best fix is to move the shared code to a third module. Importing the module instead of the name, or importing inside the function, can also solve it.

Question: Your program says ModuleNotFoundError, but pip says that the package is installed. What do you check?
Answer: Probably pip installed it for another Python. I run python -m pip show name with the same python that starts the program, and I check that the right virtual environment is active.
