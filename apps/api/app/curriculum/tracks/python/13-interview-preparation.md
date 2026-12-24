---
title: Interview preparation
level: advanced
---

## How Python interviews work
An interview for a Python job usually has several parts, and each part tests something else. If you know what is being tested, you can show it.

| Part | What they look for |
|---|---|
| short questions about the language | do you know why, not only what |
| coding task, 30 to 45 minutes | clear thinking, correct code, talking about it |
| reading or reviewing code | do you see bugs and unclear parts |
| design or scenario question | do you ask, compare choices, name risks |
| your own projects | what you decided, and what you would change |

### Answering a question about the language

A good short answer has three steps: the direct answer, the reason, and a consequence in practice. Take "What is the GIL?". Direct: one lock that lets only one thread run Python code at a time. Reason: it protects the reference counts. Consequence: threads help for waiting, and calculations need processes or C code. Then stop. The interviewer will ask for more if they want more.

If you do not know, say so, and say how you would find out or what you expect. A guess that sounds certain is the worst choice, because the next question will show it.

### Solving a coding task

1. **Repeat the task** in your own words and ask about the input. Can it be empty? Can values repeat? How large is it? Is it sorted?
2. **Write one example** with its result, and one edge case.
3. **Say the simple solution** first and its cost, even if it is slow. "Two loops, that is quadratic."
4. **Improve it.** Ask what is calculated again and again. Often a dict or a set remembers it.
5. **Write the code**, with good names, and say what you do.
6. **Test it by hand** with your example and the edge case. Find your own mistake before they do.
7. **Name the cost** in time and memory.

### Patterns that solve most tasks

| Sign in the task | Try |
|---|---|
| "count", "duplicate", "have we seen" | dict, set, `Counter` |
| "pair that adds up to" | dict with what you need, or two pointers in sorted data |
| "longest or shortest stretch that ..." | sliding window |
| "sorted", "find the first that" | binary search, `bisect` |
| "the k largest", "always the next smallest" | heap |
| "nested", "matching brackets", "undo" | stack (a list) |
| "shortest way", "level by level" | breadth first search with a `deque` |
| "all combinations" | recursion, `itertools` |
| "in how many ways", "best total" | remember results with `cache` |

### One example from start to end

"You get the list of songs that a radio station played. Find the length of the longest stretch without a repeated song."

You ask: can the list be empty? Yes, the answer is then 0. How long is it? Up to a million. The example is `["a", "b", "c", "b", "d"]`. The best stretch is `c, b, d` or `a, b, c`, so 3.

The simple way checks each start and goes on until a song repeats. That is quadratic. What is done again and again? For the next start, you check the same songs once more. So keep a **window** that has no repeats. When a song comes that is already inside, move the left edge just behind its last place.

```python
def longest_stretch(songs):
    last_place = {}
    start = best = 0
    for place, song in enumerate(songs):
        if last_place.get(song, -1) >= start:
            start = last_place[song] + 1
        last_place[song] = place
        best = max(best, place - start + 1)
    return best


print(longest_stretch(["a", "b", "c", "b", "d"]))
print(longest_stretch([]), longest_stretch(["a", "a"]))
print(longest_stretch(["a", "b", "b", "a"]))
```

Output:
```text
3
0 1
2
```

The last case is the trap. When the second "a" comes, its old place 0 lies before the window, so it must not move the start back. That is why the test says `>= start`. One pass, so linear time, and the dict needs memory for each different song.

Say these sentences aloud while you work: why the window moves, what the dict holds, which case could break it. The interviewer judges what you say as much as the code.

### Using Python well

Interviewers notice whether you know the language. Use `enumerate`, unpacking, comprehensions, `Counter`, `defaultdict` and a `key` function where they fit. But do not hide the solution in one unreadable line, and do not use a library call that **is** the task. If you are asked to write a sort, `sorted` is not the answer.

### Exercise

"You get a text with the brackets `()`, `[]` and `{}`, and other characters. Say if every bracket is closed in the right order." Write `is_balanced(text)`. State the pattern and the cost. Test `"a(b[c]{d})"`, `"(]"`, `"(("`, `")"` and `""`.

### Solution

```python
PAIRS = {")": "(", "]": "[", "}": "{"}


def is_balanced(text):
    waiting = []
    for char in text:
        if char in "([{":
            waiting.append(char)
        elif char in PAIRS:
            if not waiting or waiting.pop() != PAIRS[char]:
                return False
    return not waiting


print([is_balanced(text) for text in ["a(b[c]{d})", "(]", "((", ")", ""]])
```

Output:
```text
[True, False, False, False, True]
```

The last opened bracket must be closed first, so it is a stack. There are two easy mistakes: `")"` meets an empty stack, and `"(("` ends with brackets that are still waiting. Time and memory are linear in the length of the text.

### Key points

- Answer language questions with the fact, the reason and a consequence, and then stop.
- In a coding task ask about the input first, give the simple solution, and then improve it.
- Look for work that is done again and again, and remember it in a dict or set.
- Test your code by hand with an edge case and name the cost.
- An honest "I do not know, but I would check it this way" is better than a confident guess.

### Questions

Question: You see a solution that is quadratic. Should you stay silent until you find a better one?
Answer: No. I name the simple solution and its cost at once. It shows that I understand the task, gives me something to improve, and is a working answer if the time runs out. Then I look for repeated work.

Question: How do you recognize a sliding window task?
Answer: It asks for the longest, shortest or best stretch of neighboring items that meets a condition. I move the right edge forward one item at a time and move the left edge only when the condition breaks. Each item enters and leaves once, so the time is linear.

Question: What questions do you ask before you start to write code?
Answer: How large the input is, whether it can be empty, have duplicates or be unsorted, what to return when there is no answer, and whether I may change the input. The answers often decide which solution fits.

## Tricky output questions explained
Interviewers like short programs with a surprising result. They do not want you to learn tricks by heart. They want to see if you can explain the result from the rules. Cover the output, decide what you expect, and then compare.

### An error that still changes something

```python
box = ([1, 2], "x")
try:
    box[0] += [3]
except TypeError:
    print("error")
print(box)
```

Output:
```text
error
([1, 2, 3], 'x')
```

`box[0] += [3]` has two steps. First the list extends itself in place, which works. Then Python assigns the result to `box[0]`, and a tuple refuses that. So you get the error and the change. `box[0].append(3)` would have no second step and no error.

### Keys that are equal

```python
print({1: "int", True: "bool", 1.0: "float"})
print(len({0, False, 0.0, ""}))
```

Output:
```text
{1: 'float'}
2
```

`1`, `True` and `1.0` are equal and have the same hash, so they are one key. The first key stays, and the last value wins. In the set, the first three are equal, and the empty string is something else.

### Chained comparisons

```python
print(1 < 2 == True)
print((1 < 2) == True)
print(3 > 2 > 1, 1 in [1] == True)
```

Output:
```text
False
True
True False
```

A chain `a < b == c` means `a < b and b == c`. The first line asks if 1 is less than 2 **and** 2 equals `True`, and the second part is false. `in` is part of such chains as well: `1 in [1] == True` asks `1 in [1] and [1] == True`. Use parentheses, or better, never compare with `True`.

### finally wins

```python
def f():
    for number in [1, 2, 3]:
        try:
            return number
        finally:
            print("leaving", number)


def g():
    result = "early"
    try:
        return result
    finally:
        result = "late"


print(f())
print(g())
```

Output:
```text
leaving 1
1
early
```

`finally` runs before the function really ends. In `g`, the value to return was already fixed when `return` ran. Moving the name afterwards changes nothing. If `result` were a list and `finally` appended to it, the caller would see the change, because it is the same object. A `return` inside `finally` would replace the first one and also swallow any exception. New versions of Python warn about it.

### Names that disappear or arrive late

```python
allowed = [1, 2]
picked = (n for n in [1, 2, 3] if n in allowed)
allowed = [3]
print(list(picked))

error = "old"
try:
    int("x")
except ValueError as error:
    pass
print("error" in globals())
```

Output:
```text
[3]
False
```

A generator expression evaluates its first source at once, but the rest only when you use it. Then `allowed` is already `[3]`. In the second part, Python deletes the name after `as` at the end of the `except` part, so that the traceback does not stay alive. The old value is gone too. Save the error under another name if you need it later.

### Not a number

```python
nan = float("nan")
print(nan == nan, nan in [nan])
print([3, 1, 2].sort(), sorted([True, 0, 2]))
print(max("apple", "Banana"), "10" < "9")
```

Output:
```text
False True
None [0, True, 2]
apple True
```

`nan` is not equal to anything, not even to itself. But `in` checks first if it is the **same object**, and that is true. `sort` returns `None`. `True` counts as 1 and lies between 0 and 2. Text is compared by the numbers of its characters, and capital letters come before small ones.

### Attributes and the class

```python
class Parent:
    count = 0

    def add(self):
        self.count += 1


class Child(Parent):
    pass


a, b = Child(), Child()
a.add()
a.add()
Parent.count = 10
print(a.count, b.count, Child.count)
```

Output:
```text
2 10 10
```

`self.count += 1` reads the value from the class and writes the result into the **object**. So `a` has its own count from then on. `b` and `Child` still look in `Parent`. To count for all, write `Parent.count += 1`.

### Exercise

Say what this prints, and explain each value: `x = [1, 2, 3]`, `y = x`, `x = x + [4]`, `y += [5]`, `z = y[:]`, `z[0] = 9`, and then `print(x, y, z)`.

### Solution

```python
x = [1, 2, 3]
y = x
x = x + [4]
y += [5]
z = y[:]
z[0] = 9
print(x, y, z)
```

Output:
```text
[1, 2, 3, 4] [1, 2, 3, 5] [9, 2, 3, 5]
```

`x + [4]` builds a new list, and only `x` moves to it. `y += [5]` changes the old list in place, which now belongs to `y` alone. The slice makes a new list, so the 9 appears only in `z`.

### Key points

- Explain results from rules: names point at objects, and `+=` may change in place and then assigns.
- `1`, `True` and `1.0` are the same dict key.
- Comparisons chain, also with `==` and `in`, so use parentheses.
- `finally` runs after the return value is fixed.
- `self.x += 1` creates an attribute in the object, even if `x` came from the class.

### Questions

Question: What happens with t = ([1],) and then t[0] += [2]?
Answer: The list inside is extended, and then the assignment to the tuple raises a TypeError. So the program reports an error, but the tuple now shows ([1, 2],). It happens because += on a list changes it in place and then also assigns.

Question: What does {True: "a", 1: "b"} contain?
Answer: One entry, {True: 'b'}. True and 1 are equal and have the same hash, so they are the same key. The key object that came first stays, and the value is replaced.

Question: Why does nan in [nan] give True although nan == nan is False?
Answer: The membership test for lists checks identity first and equality second. It is the same object in the list, so the answer is True. To test for nan, I use math.isnan.

Question: What does a function return if finally contains its own return?
Answer: The value from finally. It replaces the first return value, and it also discards an exception that was on its way. That hides errors, so finally should only clean up.

## Scenario questions with full answers
In later rounds you get open questions with no single right answer. The interviewer wants to see how you think: ask, measure, compare, decide, and name what can go wrong. Think about each scenario for two minutes before you read the answer.

### Scenario 1: the slow page

"A page that shows 200 orders takes six seconds. It is written in Python with a database. What do you do?"

I start with a measurement and not with a change. Where do the six seconds go? The log of the database shows 201 queries: one for the orders and one for each customer. This is called the **N+1 problem**. Each query takes only 25 ms, but they come one after another. I load all the customers with a single query, or with a join, and connect them by a dict from id to customer. I also check the indexes, and then I measure again.

If the time were spent in Python code, I would profile it. If the page still does too much, I show 50 orders at a time. A cache comes last, because then I must decide how old the data may be and when to delete it.

### Scenario 2: the message that arrives twice

"A worker reads orders from a queue and charges the customer. Sometimes customers are charged twice. Why, and how do you prevent it?"

Most queues promise to deliver **at least once**. If the worker charges the customer and crashes before it confirms the message, the queue delivers it again. So the worker must be able to handle the same message twice with the effect of once. That property is called **idempotent**.

I give each order a unique key. In the database, a table of payments has a `UNIQUE` rule on that key. The worker first inserts the row with the state "started", then calls the payment service **with the same key**, so that the service can also recognize a repeat, and then sets the state to "paid". If the insert fails because the key exists, the worker looks at the state and continues or stops. A check in the memory of the worker is not enough, since there may be several workers.

### Scenario 3: limit the requests of a user

"Write a limiter: each user may make at most 3 requests in 10 seconds."

I ask: one process or many? What does the user get when the limit is reached? For one process I keep the times of the last requests of each user.

```python
import threading
import time
from collections import defaultdict, deque


class RateLimiter:
    def __init__(self, limit, seconds, clock=time.monotonic):
        self._limit = limit
        self._seconds = seconds
        self._clock = clock
        self._times = defaultdict(deque)
        self._lock = threading.Lock()

    def allow(self, user):
        with self._lock:
            now = self._clock()
            times = self._times[user]
            while times and times[0] <= now - self._seconds:
                times.popleft()
            if len(times) >= self._limit:
                return False
            times.append(now)
            return True


now = 0
limiter = RateLimiter(3, 10, clock=lambda: now)
answers = []
for now in [0, 1, 2, 3, 10, 10.5, 11]:
    answers.append(limiter.allow("mina"))
print(answers)
```

Output:
```text
[True, True, True, False, True, False, True]
```

The points to mention: `monotonic` cannot jump backwards. The clock is passed in, so the test needs no waiting. The lock covers the check and the change. Memory is limited to 3 times for each user, but the dict keeps users for ever, so old ones must be removed from time to time. With several processes, this state must live in a shared place, such as Redis.

### Scenario 4: review this code

"What would you change here?"

```python
def load(ids, cache={}):
    result = []
    for id in ids:
        try:
            if id not in cache:
                cache[id] = get("https://api.example.com/items/" + str(id))
            result.append(cache[id])
        except:
            pass
    return result
```

I start with what can cause damage. The bare `except` hides every error, so the caller gets fewer items and never knows. It should catch the exact network error and report the failed ids. The default dict is created once and shared by all calls, so it is a hidden cache without a limit and without an age. If a cache is wanted, it should be visible and limited. The request has no timeout. The items are loaded one after another, so a pool of threads or an address that accepts many ids would be faster. Smaller points: `id` hides a built-in function, and there are no hints and no test. I also say what is good: the function is short and has a clear purpose.

### Scenario 5: threads, processes or asyncio

"Every night we download 50,000 pictures, make them smaller and store them. It takes five hours. Make it faster."

There are two kinds of work. Downloading and storing wait. Making pictures smaller calculates. I measure both parts first. For the downloads I use a pool of threads or asyncio with a limit of, say, 50 at a time, and with timeouts and retries. For the pictures I use a pool of processes, one for each core. If the picture library releases the GIL, threads are enough. A queue with a maximum size connects the two, so that downloads do not fill the memory. I note each finished picture, so that a restart goes on where it stopped. And I ask if all 50,000 change every night. Skipping the old ones may be the largest gain of all.

### Exercise

Answer in the same style: "Two teams import your package `money`. You want to rename `add_tax(price, percent)` to `with_tax(price, *, percent)`. How do you do it without breaking them?" Include code that keeps the old name working.

### Solution

I release it in steps. First I add the new function and keep the old one, which calls the new one and gives a warning. I describe the change in the notes of the release and in the message. I search the code of both teams for uses, or ask them to run their tests with warnings shown as errors. After an agreed time, I remove the old name in a new major version.

```python
import warnings


def with_tax(price, *, percent):
    return price * (100 + percent) // 100


def add_tax(price, percent):
    warnings.warn(
        "add_tax is deprecated, use with_tax(price, percent=...)",
        DeprecationWarning,
        stacklevel=2,
    )
    return with_tax(price, percent=percent)


with warnings.catch_warnings(record=True) as caught:
    warnings.simplefilter("always")
    print(add_tax(100, 18), caught[0].category.__name__)
```

Output:
```text
118 DeprecationWarning
```

`stacklevel=2` makes the warning point at the line of the caller, which is the line that has to change.

### Key points

- Ask about size, limits and failures before you propose something.
- Measure first, and name the part of the time that you attack.
- Assume that messages arrive twice and that calls fail. Use unique keys, timeouts and limits.
- In a review, start with what loses data or hides errors, and also say what is good.
- Say what your solution does not cover and what you would do at a larger size.

### Questions

Question: What does idempotent mean, and why does it matter for a queue worker?
Answer: Doing the action twice has the same effect as doing it once. Queues usually deliver at least once, so a crash before the confirmation leads to a second delivery. With a unique key in the database, the worker recognizes the repeat and does not charge again.

Question: What is the N+1 problem?
Answer: The code makes one query for a list and then one more query for each row. With 200 rows that is 201 trips to the database. I load the related rows in one query, by a join or with all ids at once, and connect them in memory with a dict.

Question: How do you remove a function that other teams use?
Answer: I add the replacement, keep the old one as a thin wrapper with a DeprecationWarning, and tell the users what to write instead. I give them time and check for remaining uses. Then I delete it in a new major version.

Question: When is adding a cache the wrong answer?
Answer: When the real cause is not known, when the data must be exact, or when each request is different, so the cache is almost never hit. A cache adds the questions of age, size and deletion. I repair queries and algorithms first.
