---
title: What structures promise and cost
level: basic
---

## What a data structure promises
A program holds data, and it asks questions about that data. Is this user name taken? Which job is next? Which orders came in between Monday and Friday? You could keep everything in one long list and walk through it each time. With ten items nobody notices. With ten million items the program stops being useful.

A **data structure** is a way to arrange data in memory so that some chosen operations become fast. You always pay for this somewhere: with extra memory, with slower changes, or with operations that you give up. Learning data structures means learning these trades.

Here is one question asked in two ways. The program looks for a name in 1,000 names and counts how many names it compares.

```python
names = [f"user{number:04}" for number in range(1000)]


def find_by_walking(names, wanted):
    steps = 0
    for name in names:
        steps += 1
        if name == wanted:
            return True, steps
    return False, steps


def find_by_halving(names, wanted):
    low, high, steps = 0, len(names) - 1, 0
    while low <= high:
        middle = (low + high) // 2
        steps += 1
        if names[middle] == wanted:
            return True, steps
        if names[middle] < wanted:
            low = middle + 1
        else:
            high = middle - 1
    return False, steps


print(find_by_walking(names, "user0998"))
print(find_by_halving(names, "user0998"))
```

Output:
```text
(True, 999)
(True, 9)
```

The second function is so much faster because of a promise: the list is **sorted**. It looks at the middle name, and because of the order it can ignore half of the names at once. If somebody adds a name at the end without keeping the order, the function gives wrong answers without any error message.

### Invariants

A rule that must be true before and after each operation is called an **invariant**. "The list is sorted" is one. Every structure in this course is, at its heart, an invariant plus the code that protects it. When you study a new structure, ask three things.

1. What is the invariant?
2. How does it make some operation fast?
3. What must an insert or a delete do to repair it?

If you can answer these, you can rebuild the code when you have forgotten it. That is far more useful in an interview than a memorized program.

### The interface and the structure behind it

There are two levels, and people often mix them.

- An **abstract data type** says which operations exist and what they mean. A queue is one: you add at the back, and you remove from the front. Nothing is said about memory.
- A **data structure** is the concrete arrangement that carries out those operations. A queue can be built on a linked list, on an array used as a ring, or on two stacks.

The user of a queue cares about the first level. The person who has to make it fast cares about the second.

| Abstract type | What it offers | Common structures behind it |
|---|---|---|
| List | items by position | dynamic array, linked list |
| Stack | last in, first out | dynamic array, linked list |
| Queue | first in, first out | ring buffer, linked list |
| Map | a value for each key | hash table, balanced tree |
| Set | is this item present? | hash table, balanced tree, bit set |
| Priority queue | the smallest item next | binary heap |

### Questions to ask before you choose

Do not start with "which structure do I like?". Start with the work.

- Which operations run, and how often is each of them used?
- How many items are there now, and how many could there be?
- Does the order of the items matter?
- Do you need a range, such as all prices from 10 to 20, or only exact matches?
- Does the data change all the time, or is it built once and then only read?

A small example: a shop checks a discount code thousands of times an hour and adds a new code once a week. Lookups matter and inserts do not. A structure with a slow insert and a very fast lookup is right.

> For a few dozen items almost any structure is fast enough. Choose the one that makes the code easiest to read.

### Exercise

A program stores the ids of 50,000 banned accounts and checks each request against them. Today it uses `if account in banned`, where `banned` is a list. Change one thing so that the check no longer walks through the list. Count how many ids from `requests` are banned.

### Solution

```python
banned = set(range(0, 100_000, 2))
requests = [5, 8, 13, 40_000, 99_999, 100_000]

print(len(banned))
print(sum(1 for account in requests if account in banned))
```

Output:
```text
50000
2
```

A set is built for the question "is this present?". The line that asks the question did not change, because a list and a set share that part of their interface. Only the structure behind it changed.

### Key points

- A structure makes some operations fast by keeping an invariant, and it pays with memory, slower changes or missing operations.
- An abstract data type says what the operations mean, and a data structure says how they are carried out.
- Choose from the operations and how often they run, not from habit.

### Questions

Question: What is the difference between an abstract data type and a data structure?
Answer: An abstract data type describes operations and their meaning, such as a queue that adds at the back and removes from the front. A data structure is a concrete arrangement in memory that carries them out, such as a ring buffer or a linked list. One abstract type can have several structures behind it.

Question: What is an invariant, and why does it matter for a data structure?
Answer: It is a rule that is true before and after every operation, for example that a list stays sorted. The fast operations depend on it, so each insert and delete must restore it. If it is broken, lookups can return wrong answers without any error.

Question: You need to check many times whether an id is in a large collection that seldom changes. A colleague uses a list. What do you say?
Answer: Checking a list walks through it, so the cost grows with the number of ids. A hash set answers the same question in about constant time, for some extra memory. Because the collection changes seldom, the cost of building the set is paid back quickly.

Question: Is there a best data structure?
Answer: No. Each one trades something: memory, the cost of changes, or operations it cannot do well. The right one depends on which operations you run, how often, and on how much data.

## Reading the cost of your code
You want to compare two programs before you run them on a million rows. Measuring seconds helps, but seconds depend on the machine and on the input. So we count steps instead, and ask one question: **how does the number of steps grow when the input grows?**

**Big O notation** is the short way to write the answer. Let `n` be the size of the input. O(n) means that the steps grow in proportion to `n`: twice the data, about twice the work. O(1) means that the size does not matter.

### Two rules for writing it down

1. **Drop constant factors.** A loop that does three things per item takes 3n steps, and we write O(n). The factor depends on details that we do not want to study here.
2. **Keep only the part that grows fastest.** n² + 50n becomes O(n²), because for a large `n` the first part is nearly everything.

| Name | Written | Steps for n = 1,000 | Typical source |
|---|---|---|---|
| constant | O(1) | 1 | read one array element |
| logarithmic | O(log n) | about 10 | halve the data each step |
| linear | O(n) | 1,000 | one loop over the data |
| linearithmic | O(n log n) | about 10,000 | a good sort |
| quadratic | O(n²) | 1,000,000 | a loop inside a loop |
| exponential | O(2ⁿ) | more than you can run | try every subset |

A **logarithm** here answers "how many times can I halve n until 1 is left?". For 1,000 it is about 10, for a million about 20, for a billion about 30. That is why logarithmic operations feel almost free.

### How to read a program

- Steps after each other: add them, and the largest wins.
- A loop inside a loop: multiply.
- A loop that halves or doubles its counter: O(log n).
- Two different inputs: keep two letters. A loop over `a` and then over `b` is O(a + b), and a loop over `b` inside a loop over `a` is O(a × b).

The inner loop does not have to run to the end each time. Here it gets longer as `i` grows, and the total is still quadratic, because 0 + 1 + 2 + ... + (n - 1) is n(n - 1) / 2.

```python
def count_pairs(n):
    steps = 0
    for i in range(n):
        for j in range(i):
            steps += 1
    return steps


def count_halvings(n):
    steps = 0
    while n > 1:
        n //= 2
        steps += 1
    return steps


for n in (10, 100, 1000):
    print(n, count_pairs(n), count_halvings(n))
```

Output:
```text
10 45 3
100 4950 6
1000 499500 9
```

When `n` grows ten times, the pairs grow about a hundred times. The halvings only grow by three. This is what Big O predicts.

### Costs that hide inside one line

A single line can hold a whole loop. In Python these lines are not constant:

| Line | Cost | Why |
|---|---|---|
| `x in items` for a list | O(n) | walks through the list |
| `items.insert(0, x)` | O(n) | moves every item |
| `items[1:]` | O(n) | copies the items |
| `text += char` in a loop | up to O(n) each time | may copy the text |
| `sorted(items)` | O(n log n) | sorts a new list |
| `max(items)` | O(n) | looks at each item |

So `for x in a: if x in b` with two lists is quadratic, even though you see one loop.

### Best, average and worst case

One operation can have different costs for different inputs. Walking through a list to find a value takes one step when the value is first, and n steps when it is missing. We call these the **best case** and the **worst case**. The **average case** is the expected cost over typical inputs. When somebody gives you a cost without a case, they usually mean the worst case, or for hash tables the average case. In an interview, say which one you mean.

### Memory has a cost too

The same notation describes **space**. Count the extra memory that you use beyond the input. Building a set of all items is O(n) space. Swapping two items inside the array is O(1). A recursive function also uses memory: each call that has not returned yet takes a place on the **call stack**, so a recursion that goes n levels deep uses O(n) space, even if it creates no list.

Very often you can buy time with space. The next exercise is the classic case.

### Exercise

`has_duplicate(items)` returns True if any value appears twice. Write one version with two loops and O(1) extra space, and one with one loop and O(n) extra space. Test both with `[4, 1, 7, 1]`.

### Solution

```python
def slow_check(items):
    for i in range(len(items)):
        for j in range(i + 1, len(items)):
            if items[i] == items[j]:
                return True
    return False


def fast_check(items):
    seen = set()
    for item in items:
        if item in seen:
            return True
        seen.add(item)
    return False


print(slow_check([4, 1, 7, 1]), fast_check([4, 1, 7, 1]))
print(slow_check([4, 1, 7]), fast_check([4, 1, 7]))
```

Output:
```text
True True
False False
```

The first is O(n²) time and O(1) space. The second is O(n) time on average and O(n) space. Sorting first is the middle way: O(n log n) time, then compare neighbors.

### Key points

- Big O says how the work grows with the input, without constant factors and smaller parts.
- Loops after each other add, loops inside each other multiply, and halving gives a logarithm.
- Calls such as `in` on a list, slices and `insert(0, x)` hide a loop.
- Recursion uses stack memory in proportion to its depth.

### Questions

Question: What does it mean that a function is O(n log n)?
Answer: Its steps grow in proportion to n times the logarithm of n, once n is large. A good comparison sort is the usual example. For a million items it means about 20 million basic steps, compared with a million million for a quadratic method.

Question: Can an O(n²) program be faster than an O(n) program?
Answer: Yes, for small inputs. Big O drops constant factors, so a simple quadratic loop can beat a linear method that has a lot of setup work. As n grows, the linear one wins at some point.

Question: What is the cost of `for x in a: if x in b: ...` when a and b are lists?
Answer: It is O(len(a) × len(b)), because `x in b` walks through b for each x. Turning b into a set first makes it O(len(a) + len(b)) on average, for O(len(b)) extra memory.

Question: A recursive function visits a list of n items, one item per call, and creates no new objects. Is its extra space O(1)?
Answer: No. Each call waits for the next one, so n calls are on the call stack at the deepest point, and the space is O(n). In Python a deep recursion can also hit the recursion limit, so a loop is safer.

## Amortized cost of rare slow steps
Some operations are cheap nearly always and expensive now and then. Adding to the end of a Python list is one. Most of the time the item goes into a free place. Sometimes there is no free place, and the whole list must move to a larger block. If you only quote the worst case, you say "append is O(n)", and that is true but misleading. Nobody pays that price on every call.

**Amortized cost** is the total cost of a long series of operations, divided by the number of operations. It answers the question that you really have: what do n appends cost together?

### Why doubling works

Take an array that doubles its size when it is full. It starts with room for one item. Watch what is copied.

```text
append 1: size 1            copy 0
append 2: size 1 -> 2       copy 1
append 3: size 2 -> 4       copy 2
append 4: room left         copy 0
append 5: size 4 -> 8       copy 4
append 6, 7, 8: room left   copy 0
append 9: size 8 -> 16      copy 8
```

The copies are 1 + 2 + 4 + 8 + ... up to n. Such a sum is always smaller than 2n, because each part is as large as all parts before it plus one. So n appends cost n writes plus fewer than 2n copies. That is fewer than 3n steps, or fewer than 3 per append. The amortized cost is O(1).

Now compare with an array that grows by a fixed amount, say 10 places each time. It must copy 10, then 20, then 30, and so on. This sum grows with n², so each append costs O(n) on average. Growing by a **factor** is what makes the difference, not growing by a lot.

```python
def copies_needed(appends, grow):
    capacity, used, copied = 1, 0, 0
    for _ in range(appends):
        if used == capacity:
            copied += used
            capacity = grow(capacity)
        used += 1
    return copied


for n in (1_000, 10_000):
    by_factor = copies_needed(n, lambda size: size * 2)
    by_amount = copies_needed(n, lambda size: size + 10)
    print(n, by_factor, by_amount)
```

Output:
```text
1000 1023 49600
10000 16383 4996000
```

Ten times more appends mean about sixteen times more copies here with doubling (it depends on where the last doubling falls), and about a hundred times more with a fixed amount.

### Two ways to argue

In an interview you may be asked to prove the amortized cost. Two arguments are enough.

- **Add everything up.** Compute the total cost of n operations and divide by n. This is what we did above. It is called the aggregate method.
- **Save coins.** Charge each operation a little more than it costs, and save the rest for the expensive one. For the doubling array, charge three coins per append. One pays for writing the item. Two are saved. When the array is full, the items added since the last growth have saved enough to pay for moving all items, the old ones too. The savings never go below zero, so three coins are always enough. This is called the accounting method.

### What amortized does not promise

It is not the same as an average. An **average case** speaks about random or typical inputs, and an unlucky input can break it. An amortized bound holds for every series of operations. No input can make n appends to a doubling array cost more than O(n) in total.

But it does not promise anything about a single call. One append can still take a long time. That is fine for a report and can be a problem for a game or a sound program that must answer within a few milliseconds every time. There you reserve the memory in advance, or you choose a structure whose worst case is good, such as a linked list.

> Shrinking needs care. If an array halves as soon as it is half empty, then add, remove, add, remove at the border copies everything each time. Shrink only when it is a quarter full, and the amortized cost stays constant.

### Where you will meet it again

- Dynamic arrays and strings that grow.
- Hash tables that move all entries to a larger table.
- A queue made of two stacks, where one operation sometimes empties a whole stack.
- Union find, where a search makes later searches shorter.
- Monotonic stacks, where one step may remove many items, but each item is removed only once.

The last case shows a pattern worth remembering. When a loop inside a loop removes things, ask how often each item can be removed in total. If the answer is once, both loops together are O(n).

### Exercise

A stack has a normal `push`, which costs 1, and `pop_many(k)`, which removes up to k items and costs 1 for each. Somebody says: "pop_many is O(n), so n operations cost O(n²)." Simulate 1,000 operations in which every tenth one is `pop_many(100)`, the others are `push`, and print the total cost.

### Solution

```python
stack, cost = [], 0
for turn in range(1, 1001):
    if turn % 10 == 0:
        for _ in range(min(100, len(stack))):
            stack.pop()
            cost += 1
    else:
        stack.append(turn)
        cost += 1
print(cost)
```

Output:
```text
1800
```

There were 900 pushes, and each pushed item can be popped at most once, so the total can never be more than twice the number of pushes. Each operation is O(1) amortized, although a single `pop_many` can be long.

### Key points

- Amortized cost is the total cost of a series of operations divided by their number.
- Growing by a factor gives O(1) amortized appends, and growing by a fixed amount gives O(n).
- An amortized bound holds for every input, but one single call may still be slow.
- If each item can be removed only once, a loop inside a loop can still be linear in total.

### Questions

Question: Why is appending to a dynamic array O(1) amortized, although a resize copies everything?
Answer: The array grows by a factor, so resizes get rarer as it gets larger. With doubling, all copies for n appends add up to fewer than 2n. Divided by n, that is a constant per append.

Question: What is the difference between amortized and average case?
Answer: An amortized cost is an average over a series of operations, and it holds for any input. An average case is an expectation over typical or random inputs, so a bad input can be worse. An append is O(1) amortized, while a hash lookup is O(1) in the average case.

Question: What would happen if a list grew by 1,000 places each time?
Answer: It would copy 1,000 items, then 2,000, then 3,000, so the total for n appends grows with n squared. Each append would then cost O(n) amortized. A larger fixed step only makes the constant smaller.

Question: You write audio software that must finish each step within two milliseconds. Is an O(1) amortized append good enough?
Answer: Not by itself, because one append may trigger a resize that copies a lot. I would reserve enough capacity before the audio starts, or use a ring buffer with a fixed size, so that no single step is slow.
