---
title: Names, objects and copies
level: basic
---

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
