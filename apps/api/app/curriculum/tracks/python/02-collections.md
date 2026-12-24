---
title: Lists, tuples, dicts and sets
level: basic
---

## Lists and slices
Programs work with groups of things: orders, names, measurements. A **list** keeps values in order, can grow and shrink, and can hold any kind of object. You write it in square brackets.

```python
queue = ["Mina", "Omar"]
queue.append("Lena")
queue.insert(0, "Ravi")
print(queue, len(queue))
print(queue[0], queue[-1])
queue[1] = "Tara"
last = queue.pop()
print(last, queue)
```

Output:
```text
['Ravi', 'Mina', 'Omar', 'Lena'] 4
Ravi Lena
Lena ['Ravi', 'Tara', 'Omar']
```

Positions start at 0, and negative positions count from the end, as with strings. Unlike a string, a list is **mutable**: `queue[1] = "Tara"` changes the list itself. A position that does not exist raises an `IndexError`.

### The methods and their cost

A list is stored as one block of places next to each other. This explains why some operations are fast and others get slower as the list grows. In the table, "constant" means that the time does not depend on the length, and "grows" means that it grows with the length.

| Operation | Effect | Time |
|---|---|---|
| `a[i]`, `a[i] = x` | read or replace one item | constant |
| `a.append(x)` | add at the end | constant on average |
| `a.pop()` | remove and give back the last item | constant |
| `a.insert(0, x)`, `a.pop(0)` | add or remove at the front | grows |
| `x in a`, `a.index(x)`, `a.count(x)` | search from the start | grows |
| `a.remove(x)` | remove the first equal item | grows |
| `a.extend(b)`, `a += b` | add all items of `b` | grows with `b` |
| `a.reverse()`, `a.sort()` | reorder in place | grows, more for sort |

`append` adds its argument as **one** item. `a.append([1, 2])` puts a list inside the list. `extend` adds the items one by one.

Methods that change a list give back `None`. So `a = a.sort()` loses your list: the sort happened, and then the name `a` was pointed at `None`. Use `a.sort()` alone, or `b = sorted(a)`, which makes a new sorted list. Both sort from small to large, and `reverse=True` turns the order around.

### Slices

A **slice** takes a part of a list and builds a new list from it. The form is `a[start:stop:step]`. The start is included, the stop is not. Each part may be left out.

```python
days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
print(days[:5])
print(days[5:])
print(days[-2:])
print(days[::3])
print(days[::-1][:2])
print(days[4:99])
```

Output:
```text
['Mon', 'Tue', 'Wed', 'Thu', 'Fri']
['Sat', 'Sun']
['Sat', 'Sun']
['Mon', 'Thu', 'Sun']
['Sun', 'Sat']
['Fri', 'Sat', 'Sun']
```

Because the stop is left out, `days[:5]` and `days[5:]` split the list with nothing missing and nothing twice. A slice that runs past the end is no error. It simply stops at the end, which is different from a single position.

You can also assign to a slice: `days[1:3] = ["X"]` replaces two items with one, and `del days[:2]` removes the first two.

### Lists inside lists

A table can be a list of rows. `grid[1][0]` means row 1, then column 0.

Making such a table has a famous trap. `*` repeats a list, but it repeats the **same** objects.

```python
wrong = [[0] * 3] * 2
wrong[0][0] = 9
print(wrong)

right = []
for _ in range(2):
    right.append([0] * 3)
right[0][0] = 9
print(right)
```

Output:
```text
[[9, 0, 0], [9, 0, 0]]
[[9, 0, 0], [0, 0, 0]]
```

In `wrong` there is one inner list that appears twice, so one change shows in both rows. In `right` every turn of the loop builds a new row. `[0] * 3` is safe, because a number cannot change. The name `_` is a custom that says "I do not need this value".

### Copying

`b = a` does not copy a list. It gives the same list a second name. To get a separate list, write `a.copy()` or `a[:]`. The next chapter has a whole lesson on this, because it explains many bugs.

> When you often add or remove at the front, use `collections.deque`, which is fast at both ends. You will meet it in the chapter on the standard library.

### Exercise

You have `readings = [18, 21, 25, 24, 19, 17, 22]`. Print the first three, the last three, every second reading, and the readings without the first and the last one.

### Solution

```python
readings = [18, 21, 25, 24, 19, 17, 22]
print(readings[:3])
print(readings[-3:])
print(readings[::2])
print(readings[1:-1])
```

Output:
```text
[18, 21, 25]
[19, 17, 22]
[18, 25, 19, 22]
[21, 25, 24, 19, 17]
```

None of these lines changes `readings`, because every slice is a new list.

### Key points

- Reading by position and adding at the end are fast. Searching and working at the front get slower as the list grows.
- `sort`, `reverse` and `append` change the list and give back `None`.
- A slice includes the start, leaves out the stop, and never fails for being too long.
- `[[0] * 3] * 2` holds one inner list twice.

### Questions

Question: What is the difference between append and extend?
Answer: append adds its argument as one item, so appending a list gives a list inside a list. extend goes through its argument and adds each item. a += b behaves like extend.

Question: Why does result = numbers.sort() leave you with None?
Answer: sort changes the list in place and returns None, to show that nothing new was made. If you want a new list, use sorted(numbers), which leaves the original alone.

Question: Why is pop(0) slow on a long list, and what do you use instead?
Answer: The items sit next to each other in memory, so removing the first one moves all the others one place. The time grows with the length. collections.deque has popleft, which takes constant time.

Question: You create a board with [[0] * 3] * 3, set one cell, and a whole column changes. Why?
Answer: The outer * repeats a reference to one inner list, so all rows are the same object. Build each row separately, for example with [[0] * 3 for _ in range(3)].

## Tuples and unpacking
A **tuple** is a fixed row of values. You write it with commas, usually inside parentheses: `point = (3, 7)`. You can read it like a list, with `point[0]`, slices, `len` and `in`. But it cannot grow, shrink or have an item replaced. Trying gives a `TypeError`.

Why have a second kind of list that can do less? Because the two say different things to the reader.

- A list is a group of similar things, and the number may change: all orders of today.
- A tuple is one record whose places have different meanings: a name, a price and a date.

A tuple also has practical advantages. It can be a key in a dictionary, when everything inside it is unchangeable too. It uses a little less memory. And nobody can change it behind your back.

The comma makes the tuple, not the parentheses. `(5)` is just the number 5, and `(5,)` is a tuple with one item. The empty tuple is `()`.

### Unpacking

You can give names to all the parts at once. This is called **unpacking**, and it works with any group of values, not only with tuples.

```python
order = ("lamp", 2, 24.5)
name, count, price = order
print(name, count * price)

first, *middle, last = [10, 20, 30, 40, 50]
print(first, middle, last)

for city, (low, high) in [("Oslo", (-3, 2)), ("Pune", (14, 30))]:
    print(city, high - low)
```

Output:
```text
lamp 49.0
10 [20, 30, 40] 50
Oslo 5
Pune 16
```

- The number of names must match the number of values. Otherwise you get a `ValueError` such as "too many values to unpack".
- One name may have a star. It collects everything that is left into a list, and that list may be empty.
- Unpacking can go into nested values, and it works in the first line of a `for`, which is why `for key, value in ...` reads so well.

If you do not need a part, call it `_`: `name, _, price = order`.

This is also how `a, b = b, a` works. The right side builds the tuple `(b, a)` first. Then its two values are unpacked into the names.

### Giving back more than one value

A function that seems to return two values really returns one tuple. `divmod(135, 60)` gives `(2, 15)`, and `hours, rest = divmod(135, 60)` unpacks it at once.

### Named fields

`order[2]` says little to a reader. For a small record, a **named tuple** gives each place a name and is still a tuple.

```python
from collections import namedtuple

Order = namedtuple("Order", ["name", "count", "price"])
order = Order("lamp", 2, 24.5)
print(order.name, order[1])
print(order)
print(order._replace(count=5))
print(order.count)
```

Output:
```text
lamp 2
Order(name='lamp', count=2, price=24.5)
Order(name='lamp', count=5, price=24.5)
2
```

`_replace` builds a new record, because a tuple never changes. For records with behavior or with fields that change, use a dataclass, which has its own lesson in the chapter on classes.

### Unchangeable, but only one level deep

A tuple holds references to objects. It cannot be made to hold other objects, but an object inside it can still change.

```python
team = ("Reds", ["Mina", "Omar"])
team[1].append("Lena")
print(team)
try:
    team[0] = "Blues"
except TypeError as error:
    print("TypeError:", error)
```

Output:
```text
('Reds', ['Mina', 'Omar', 'Lena'])
TypeError: 'tuple' object does not support item assignment
```

`try` and `except` catch the error so that the program can go on. They are explained in the chapter on errors. This tuple cannot be a dictionary key, because it contains a list.

### Comparing tuples

Tuples and lists compare item by item from the left. The first difference decides. `(2, 9) < (3, 1)` is true, because 2 is less than 3 and the rest is not looked at. That makes tuples useful for sorting by several things: sort by `(year, month)` and you get the order that you expect.

### Exercise

You have `rows = [("Mina", 81, 77), ("Omar", 90), ("Lena", 60, 70, 95)]`. Each row has a name and one or more scores. For each row print the name, the number of scores and the best score. The first line is `Mina 2 81`.

### Solution

```python
rows = [("Mina", 81, 77), ("Omar", 90), ("Lena", 60, 70, 95)]
for name, *scores in rows:
    print(name, len(scores), max(scores))
```

Output:
```text
Mina 2 81
Omar 1 90
Lena 3 95
```

The star takes any number of scores, so the loop does not care that the rows have different lengths.

### Key points

- Use a tuple for a fixed record and a list for a group that can change.
- The comma makes the tuple: `(5,)` has one item, and `(5)` is a number.
- Unpacking gives names to all parts, and one starred name collects the rest in a list.
- A tuple can be a dictionary key only when everything inside it can be hashed.

### Questions

Question: When do you choose a tuple instead of a list?
Answer: When the values form one fixed record, such as a pair of coordinates, or when I need the group as a dictionary key or a set member. It also tells the reader that the group will not change. For a collection of similar items that grows, I use a list.

Question: Is a tuple always immutable?
Answer: The tuple itself is: it always holds the same objects. But if one of these objects is mutable, such as a list, that object can still change. Such a tuple cannot be hashed, so it cannot be a dictionary key.

Question: How does a, b = b, a work without a third variable?
Answer: The right side is evaluated first, so both old values are taken before any name moves. Then the names on the left are assigned from left to right.

Question: What does first, *rest = [1] give?
Answer: first is 1 and rest is an empty list. A starred name takes whatever is left, and that may be nothing. With an empty list on the right, it would fail, because first needs a value.

## Dictionaries
A list finds a value by its position. Often you want to find it by a name: the price of "lamp", or the user with number 1042. A **dictionary**, or `dict`, connects **keys** to **values**.

```python
prices = {"lamp": 25, "pen": 2}
prices["bag"] = 40
prices["pen"] = 3
print(prices["lamp"], len(prices))
print("clock" in prices)
del prices["lamp"]
print(prices)
```

Output:
```text
25 3
False
{'pen': 3, 'bag': 40}
```

Assigning to a new key adds a pair. Assigning to a key that exists replaces its value, so each key appears once. A dict remembers the order in which keys were added, and this is a promise of the language since Python 3.7. Replacing a value keeps its place.

Finding a key takes about the same time whether the dict has ten entries or ten million. Python does not search. It calculates a number from the key, called a **hash**, and the hash says where to look. For this to work, a key must not change, so strings, numbers and tuples of them can be keys, and lists and dicts cannot. Values can be anything.

### When the key is missing

`prices["clock"]` raises a `KeyError` if the key is not there. You have three good answers.

- `prices.get("clock")` gives `None`, and `prices.get("clock", 0)` gives 0. The dict does not change.
- `if "clock" in prices:` tests first.
- `prices.setdefault("clock", [])` gives the value, and stores the default if the key was missing.

Use square brackets when a missing key means that something is wrong. The error then shows the problem at the right place. Use `get` when missing is normal.

### Going through a dict

```python
stock = {"lamp": 4, "pen": 120, "bag": 0}
for name, count in stock.items():
    print(name, count)
print(list(stock), sum(stock.values()))
print(max(stock, key=stock.get))
```

Output:
```text
lamp 4
pen 120
bag 0
['lamp', 'pen', 'bag'] 124
pen
```

A loop over a dict gives its keys. `items()` gives pairs, which you unpack, and `values()` gives only the values. These three are **views**: they do not copy, and they show later changes to the dict.

`max(stock, key=stock.get)` goes through the keys and compares them by what `stock.get` gives for each. So the result is the key with the largest value.

> Adding or removing keys while you loop over a dict raises a `RuntimeError`. Loop over `list(stock)` when you need to delete.

### Counting and grouping

These two patterns appear in almost every program and in many interviews.

```python
words = ["red", "blue", "red", "green", "red"]
counts = {}
for word in words:
    counts[word] = counts.get(word, 0) + 1
print(counts)

by_length = {}
for word in words:
    by_length.setdefault(len(word), set()).add(word)
print(by_length[3], by_length[4])
```

Output:
```text
{'red': 3, 'blue': 1, 'green': 1}
{'red'} {'blue'}
```

`counts.get(word, 0)` reads the old count, or 0 the first time. In the second part, `setdefault` makes an empty set the first time a length appears, gives back the set that is stored, and `add` puts the word in. A set is a group without duplicates; it is the subject of the next lesson. The standard library has `Counter` and `defaultdict`, which do both jobs for you, but you should be able to write them by hand.

### Combining dicts

`{**defaults, **chosen}` and `defaults | chosen` build a new dict. When a key is in both, the value from the right wins. `|` works for dicts since Python 3.9. `defaults.update(chosen)` changes `defaults` itself.

### Dicts inside dicts

Data from the web often arrives as dicts in lists in dicts. Reach into it step by step: `user["address"]["city"]`. If any step may be missing, `user.get("address", {}).get("city")` gives `None` instead of an error. The empty dict keeps the second `get` working. It does not help when the key exists with the value `None`.

### Exercise

You have `sales = [("lamp", 2), ("pen", 10), ("lamp", 1), ("bag", 1), ("pen", 5)]`. Build a dict with the total for each product, and then print the products with at least 3 pieces sold, in the order in which they first appeared. The result is `lamp 3` and `pen 15`.

### Solution

```python
sales = [("lamp", 2), ("pen", 10), ("lamp", 1), ("bag", 1), ("pen", 5)]
totals = {}
for name, count in sales:
    totals[name] = totals.get(name, 0) + count
for name, count in totals.items():
    if count >= 3:
        print(name, count)
```

Output:
```text
lamp 3
pen 15
```

The dict keeps the order of the first appearance, so no extra list is needed.

### Key points

- A dict finds a value by its key in about constant time, however large it is.
- Keys must be hashable: strings, numbers and tuples of such values are fine, lists are not.
- `d[key]` raises `KeyError`, and `d.get(key, default)` does not.
- Dicts keep the order in which keys were added.
- `counts[x] = counts.get(x, 0) + 1` is the counting pattern.

### Questions

Question: Why can a list not be a dictionary key?
Answer: The dict finds the place of a key from its hash. A list can change, and then its hash would have to change too, so the entry could no longer be found. For this reason lists have no hash, and Python raises a TypeError. A tuple with the same items works if these can be hashed.

Question: When would you use d[key] and when d.get(key)?
Answer: I use d[key] when the key must be there, so that a missing one raises a KeyError at once. I use get with a default when a missing key is a normal case. Using get everywhere hides mistakes, because None travels on and fails later in another place.

Question: How do you find the key with the largest value?
Answer: max(d, key=d.get). max goes through the keys, and the key function tells it to compare them by their values. If several keys share the largest value, the first one is returned.

Question: You delete entries from a dict inside a loop over it and get a RuntimeError. How do you fix it?
Answer: The size of a dict must not change while you iterate over it. I loop over a copy of the keys with list(d), or I build a new dict with only the entries that I want to keep.

## Sets and choosing a collection
A **set** is a group of values with no duplicates and no positions. It answers one question very fast: is this value in the group?

```python
seen = {"red", "blue"}
seen.add("green")
seen.add("red")
print(len(seen), "red" in seen)

emails = ["a@example.com", "b@example.com", "a@example.com"]
print(len(emails), len(set(emails)))
print(sorted(set(emails)))
```

Output:
```text
3 True
3 2
['a@example.com', 'b@example.com']
```

Adding a value that is already there changes nothing. `set(emails)` removes duplicates. A set has no order that you can rely on, so sort it when you print it or compare it with other output. Its members must be hashable, just like dict keys, because a set works in the same way as a dict without values.

`{}` is an empty **dict**. An empty set is `set()`. `frozenset` is a set that cannot change, so it can itself be a member of a set or a key in a dict.

### Comparing groups

Sets know the operations from school mathematics.

| Operator | Meaning | `{1, 2, 3}` and `{3, 4}` |
|---|---|---|
| `a & b` | in both | `{3}` |
| `a \| b` | in at least one | `{1, 2, 3, 4}` |
| `a - b` | in the first and not in the second | `{1, 2}` |
| `a ^ b` | in exactly one | `{1, 2, 4}` |
| `a <= b` | is every member of `a` also in `b`? | `False` |

They replace loops. Which users have an account but never placed an order? `users - buyers`. Does this person have all the needed rights? `needed <= granted`.

`remove(x)` raises a `KeyError` when `x` is missing, and `discard(x)` does not.

### Why it matters for speed

`x in some_list` compares with the items one after another. `x in some_set` calculates the hash and goes almost directly to the right place. For one test on a short list you will not notice. Inside a loop you will: with 50,000 orders and 50,000 blocked users, a list needs up to 2.5 billion comparisons, and a set needs about 50,000 lookups. A change of one line turns minutes into milliseconds.

```python
blocked = ["u7", "u9", "u13"]
orders = [("u1", 20), ("u9", 35), ("u4", 12)]

blocked_set = set(blocked)
allowed = []
for user, amount in orders:
    if user not in blocked_set:
        allowed.append((user, amount))
print(allowed)
```

Output:
```text
[('u1', 20), ('u4', 12)]
```

Build the set **once**, before the loop. Writing `if user not in set(blocked)` inside the loop would build it again for each order, and nothing would be gained.

### Removing duplicates and keeping the order

A set forgets the order. A dict does not, and its keys are unique, so `list(dict.fromkeys(items))` gives the items without duplicates in the order of their first appearance.

### Which collection should you choose?

| You need | Choose | Why |
|---|---|---|
| items in order, may change, may repeat | list | fast by position and at the end |
| one fixed record, or a key made of parts | tuple | cannot change, can be hashed |
| find a value by a name or number | dict | fast lookup by key |
| only "is it in there?" or no duplicates | set | fast membership test |
| add and remove at both ends | deque | fast at the front too |

Ask what you will do most often with the data. If you store items once and search them a thousand times, prepare a dict or a set. If you only go through them in order, a list is simplest and uses the least memory.

It is normal to keep the same data in two forms. A list of orders shows them in order, and a dict from order number to order finds one. The cost is that you must update both.

### Exercise

Three lists show who came to three meetings: `["Mina", "Omar", "Lena"]`, `["Omar", "Lena", "Ravi"]` and `["Lena", "Omar"]`. Print who came to all three, who came to at least one, and who came only to the first. Print each group in alphabetical order.

### Solution

```python
first = {"Mina", "Omar", "Lena"}
second = {"Omar", "Lena", "Ravi"}
third = {"Lena", "Omar"}
print(sorted(first & second & third))
print(sorted(first | second | third))
print(sorted(first - second - third))
```

Output:
```text
['Lena', 'Omar']
['Lena', 'Mina', 'Omar', 'Ravi']
['Mina']
```

Each question is one expression. With lists you would need a loop for each.

### Key points

- A set holds unique, hashable values and has no order that you can rely on.
- `in` takes about constant time in a set or dict and grows with the length in a list.
- Build the set once before the loop, not inside it.
- `{}` is an empty dict, and `set()` is an empty set.
- `list(dict.fromkeys(items))` removes duplicates and keeps the order.

### Questions

Question: A loop checks if item not in done for 100,000 items, where done is a growing list, and it takes minutes. What do you change?
Answer: Each check goes through the list, so the total work grows with the square of the number of items. I make done a set, where a check takes about constant time, and the total becomes linear. If I also need the order, I keep a list next to the set.

Question: How do you remove duplicates from a list but keep the first appearance of each item in order?
Answer: list(dict.fromkeys(items)). Dict keys are unique and keep the order of insertion. A plain set would lose the order. Both need hashable items.

Question: What is the difference between remove and discard on a set?
Answer: Both take a member out. If it is missing, remove raises a KeyError and discard does nothing. I use remove when a missing member would be a bug.

Question: Can you put a set inside another set?
Answer: Not a normal set, because it can change and so has no hash. A frozenset cannot change, so it can be a member of a set or a key of a dict.

## Comprehensions
A very common job is: go through some values, keep some of them, change each one, and collect the result. With a loop it takes four lines. A **comprehension** says the same in one expression.

```python
prices = [12, 40, 7, 25]

with_tax = []
for price in prices:
    if price > 10:
        with_tax.append(price * 120 // 100)
print(with_tax)

print([price * 120 // 100 for price in prices if price > 10])
```

Output:
```text
[14, 48, 30]
[14, 48, 30]
```

Read it in this order: `for price in prices` is the loop, `if price > 10` is the filter, and the front part `price * 120 // 100` is what goes into the list. The filter is optional. The square brackets say that the result is a list.

The benefit is not only the shorter text. The reader sees at once that a new list is built and that nothing else happens. It is also a little faster than calling `append` in a loop.

### Dicts and sets too

```python
prices = {"pen": 2, "bag": 40, "lamp": 25}
print({name: price * 2 for name, price in prices.items()})
print({price: name for name, price in prices.items()}[40])
words = ["Tea", "tea", "MILK", "milk"]
print(sorted({word.lower() for word in words}))
```

Output:
```text
{'pen': 4, 'bag': 80, 'lamp': 50}
bag
['milk', 'tea']
```

Braces with `key: value` build a dict, and braces with single values build a set. The second line turns the dict around, so that you can look up a name by its price. If two names had the same price, the later one would win.

### A filter or a choice

An `if` at the end removes items. An `if ... else` at the front keeps every item and chooses its value. They look alike and do different jobs.

- `[n for n in numbers if n > 0]` keeps only the positive numbers.
- `[n if n > 0 else 0 for n in numbers]` keeps all of them and replaces the negative ones with 0.

Writing `[n for n in numbers if n > 0 else 0]` is a `SyntaxError`.

### Two loops

You can write more than one `for`. They run in the same order as nested loops, from left to right.

```python
rows = [[1, 2], [3, 4], [5]]
print([number for row in rows for number in row])
print([[row[i] for row in rows[:2]] for i in range(2)])
sizes = ["S", "M"]
colors = ["red", "blue"]
print([f"{color}-{size}" for color in colors for size in sizes])
```

Output:
```text
[1, 2, 3, 4, 5]
[[1, 3], [2, 4]]
['red-S', 'red-M', 'blue-S', 'blue-M']
```

The first line flattens a list of lists. The second has a comprehension **inside** another one: for each column number, it collects that column from the rows, so rows and columns change places. The third makes all pairs.

More than two loops, or two loops with filters, are hard to read. Use normal loops then. Nobody gets points for the shortest code.

### Generator expressions

If you only need a total, you do not need a list. Without the square brackets you get a **generator expression**, which makes one value at a time and stores none.

```python
orders = [("lamp", 25), ("pen", 2), ("bag", 40)]
print(sum(price for name, price in orders if price > 10))
print(any(price > 30 for name, price in orders))
print(all(name for name, price in orders))
print(max(len(name) for name, price in orders))
```

Output:
```text
65
True
True
4
```

`any` is true if at least one value is true, and it stops at the first one. `all` is true if every value is true, and it stops at the first false one. With an empty group, `any` gives `False` and `all` gives `True`.

### When not to use one

- When you do something for its effect, such as printing or saving. A comprehension that builds a list of `None` values only to call a function is confusing. Write a loop.
- When a step can fail and you want to handle the error for each item. There is no place for `try` inside a comprehension.
- When you want to stop early. There is no `break`.

The name in a comprehension exists only inside it. After `[n for n in data]`, a name `n` that you had before still has its old value.

### Exercise

You have `files = ["a.txt", "photo.PNG", "notes.txt", "icon.png", "data.csv"]`. Build a list of the names that end in `.png`, whatever the case, and then a dict that connects each file name to its length, for names of more than 5 letters only.

### Solution

```python
files = ["a.txt", "photo.PNG", "notes.txt", "icon.png", "data.csv"]
print([name for name in files if name.lower().endswith(".png")])
print({name: len(name) for name in files if len(name) > 5})
```

Output:
```text
['photo.PNG', 'icon.png']
{'photo.PNG': 9, 'notes.txt': 9, 'icon.png': 8, 'data.csv': 8}
```

The filter tests the lower case form, but the original name goes into the result.

### Key points

- `[value for item in group if test]` builds a new list from a loop and a filter.
- An `if` at the end filters. An `if ... else` at the front chooses a value.
- Several `for` parts run from left to right, like nested loops.
- Use a generator expression inside `sum`, `any`, `all` and `max`, so that no list is built.
- Use a normal loop for side effects, error handling or complex logic.

### Questions

Question: What is the difference between a list comprehension and a generator expression?
Answer: The comprehension builds the whole list at once, and I can use it many times. The generator expression makes one value at a time when asked and can be used only once, so it needs almost no memory. For a single sum or any, I use the generator expression.

Question: How do you flatten a list of lists with a comprehension?
Answer: [item for row in rows for item in row]. The for parts stand in the same order as in nested loops: the outer loop first, then the inner one.

Question: What do any([]) and all([]) give, and why does it matter?
Answer: any([]) is False and all([]) is True. all looks for a false value and finds none in an empty group. So a check such as all(test_passed) succeeds with no tests at all, and I test for an empty group separately when that matters.

Question: When is a normal loop better than a comprehension?
Answer: When the body has side effects, needs a try block, has to stop early with break, or needs more than one or two loops and filters. A comprehension should show in one look what the result is.
