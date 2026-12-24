---
title: Stacks, queues and deques
level: intermediate
---

## Stacks and the problems they solve
A **stack** allows two changes only: put an item on top (**push**) and take the top item off (**pop**). The last item in is the first one out, called LIFO. You cannot reach into the middle. This limit is useful, because it fits every situation in which the newest open thing must be finished first: a function that was called last returns first, the last edit is undone first, and the last opened bracket is closed first.

```text
push A    push B    push C    pop -> C    push D

                    | C |                 | D |
          | B |     | B |     | B |       | B |
| A |     | A |     | A |     | A |       | A |
```

### Building one

A dynamic array is the natural base. The top of the stack is the **end** of the array, because appending and removing there is O(1). If you used the front, each operation would move all items. In Python a list already is a stack: `append`, `pop()` and `items[-1]` to look at the top. In Java use `ArrayDeque` and not the old class `Stack`. C++ has `std::stack`.

A linked list works as well, with the top at the head. Every push is then O(1) in the worst case, but each item needs a node.

| Operation | On a dynamic array | On a linked list |
|---|---|---|
| push | O(1) amortized | O(1) |
| pop, look at the top | O(1) | O(1) |
| find a value | O(n) | O(n) |

### Matching brackets

Problem: is every bracket closed by the right partner, in the right order? Push each opening bracket. A closing bracket must fit the one on top.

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


print(is_balanced("f(a[0], {b})"), is_balanced("(]"))
print(is_balanced("(("), is_balanced(")"))
```

Output:
```text
True False
False False
```

There are three ways to fail, and people forget one of them: the wrong partner, nothing left to close, and something still open at the end.

### A stack that knows its minimum

Problem: build a stack with push, pop, top and `minimum`, all in O(1). A single variable for the minimum is not enough. When the minimum is popped, you do not know the next smallest. So remember, with each item, the minimum of everything up to that item.

```python
class MinStack:
    def __init__(self):
        self._items = []

    def push(self, value):
        lowest = value
        if self._items:
            lowest = min(value, self._items[-1][1])
        self._items.append((value, lowest))

    def pop(self):
        return self._items.pop()[0]

    def minimum(self):
        return self._items[-1][1]


stack = MinStack()
for value in (5, 2, 8):
    stack.push(value)
print(stack.minimum())
stack.pop()
stack.pop()
print(stack.minimum())
```

Output:
```text
2
5
```

This works because everything below an item stays unchanged as long as the item is there. That property of stacks is the reason why the stored minimum never becomes wrong.

### Evaluating an expression

How does a program calculate `2 + 3 * (4 - 1)`? The multiplication must happen before the addition, although it comes later in the text. The operator that arrived first has to wait, which again asks for a stack.

Use one stack for numbers and one for operators. When a new operator arrives, first apply all waiting operators that bind at least as strongly. A closing bracket applies everything back to its opening bracket.

```python
import re

STRENGTH = {"+": 1, "-": 1, "*": 2, "/": 2}


def apply(numbers, operator):
    right, left = numbers.pop(), numbers.pop()
    results = {"+": left + right, "-": left - right, "*": left * right}
    numbers.append(left // right if operator == "/" else results[operator])


def calculate(text):
    numbers, waiting = [], []
    for token in re.findall(r"\d+|[-+*/()]", text):
        if token.isdigit():
            numbers.append(int(token))
        elif token == "(":
            waiting.append(token)
        elif token == ")":
            while waiting[-1] != "(":
                apply(numbers, waiting.pop())
            waiting.pop()
        else:
            while (waiting and waiting[-1] != "("
                   and STRENGTH[waiting[-1]] >= STRENGTH[token]):
                apply(numbers, waiting.pop())
            waiting.append(token)
    while waiting:
        apply(numbers, waiting.pop())
    return numbers[0]


print(calculate("2 + 3 * (4 - 1)"), calculate("10 - 4 - 3"))
```

Output:
```text
11 3
```

Follow the first example:

```text
read       numbers       waiting
2          2
+          2             +
3          2 3           +
*          2 3           + *          * is stronger, so + waits
(          2 3           + * (
4 - 1      2 3 4 1       + * ( -
)          2 3 3         + *          4 - 1 was applied
end        2 9           +            3 * 3
end        11                         2 + 9
```

The first number popped is the **right** operand. Mixing them up is invisible with + and wrong with -. The sign `>=` makes 10 - 4 - 3 run from left to right. With `>` it would calculate 10 - (4 - 3).

### Recursion and stacks

Each function call puts a frame on the call stack, with its local variables and the place to return to. So every recursion can be written as a loop with your own stack. You do this when the depth could exceed the limit of the language. In Python the default limit is about 1,000 calls.

### Exercise

Simplify a path as a file system does. `"/home/./user/../docs//"` becomes `"/home/docs"`: `.` means this folder, `..` means one folder up, and empty parts are ignored. Going up from the root stays at the root.

### Solution

```python
def simplify(path):
    folders = []
    for part in path.split("/"):
        if part == "..":
            if folders:
                folders.pop()
        elif part and part != ".":
            folders.append(part)
    return "/" + "/".join(folders)


print(simplify("/home/./user/../docs//"), simplify("/../a/b/.."))
```

Output:
```text
/home/docs /a
```

Going up removes the folder that was entered last, so the open folders form a stack.

### Key points

- A stack gives back the newest item first, in O(1), and its natural base is the end of a dynamic array.
- Use it when the newest open thing must be finished first.
- Store extra facts, such as the minimum, with each item, since what lies below cannot change.
- When you apply an operator, the first number popped is the right operand.

### Questions

Question: How do you build a stack that returns its minimum in O(1)?
Answer: Store with each item the minimum of all items up to it. A push compares the new value with the stored minimum of the item below. A pop removes both together, so the item below still has the right minimum.

Question: Why is the top of an array-based stack at the end and not at the front?
Answer: Adding or removing at the end of a dynamic array moves nothing and is O(1) amortized. At the front, each operation would move all other items, which is O(n).

Question: How can you turn a recursive function into a loop?
Answer: Keep your own stack with the work that is still open, which is what the call stack does. Push the first task, and in a loop pop a task, do its work and push the new tasks. This avoids the recursion limit.

Question: What are the three ways in which a text with brackets can be wrong?
Answer: A closing bracket meets the wrong opening one, a closing bracket comes when nothing is open, or something is still open at the end. The code needs a check for each, and the last one happens after the loop.

## Queues, ring buffers and deques
A **queue** gives back the oldest item first. This is called FIFO: first in, first out. It fits everything that waits its turn: jobs, messages, print requests, or the nodes to visit in a breadth-first search. Adding at the back is called **enqueue**, and removing at the front is called **dequeue**.

### Why a list is a bad queue

`items.pop(0)` removes the first item of a Python list, and then all other items move one place. With a queue of 100,000 items that is 100,000 moves for each removal. A program can work in tests and become slow in production for this reason alone.

### The ring buffer

An array can still be a good queue if the items stay where they are and the **front** moves instead. When the back reaches the end of the array, it continues at the beginning, where places have become free. This is a **ring buffer**, also called a circular buffer.

```text
capacity 5, front marks the oldest item

add A B C D        [A][B][C][D][ ]     front 0, size 4
remove twice       [ ][ ][C][D][ ]     front 2, size 2
add E, F           [F][ ][C][D][E]     front 2, size 4
                    ^ went around
```

The place of a new item is `(front + size) % capacity`. The remainder is what makes the array a ring.

```python
class RingQueue:
    def __init__(self, capacity=2):
        self._slots = [None] * capacity
        self._front = self._size = 0

    def __len__(self):
        return self._size

    def enqueue(self, value):
        if self._size == len(self._slots):
            self._grow()
        back = (self._front + self._size) % len(self._slots)
        self._slots[back] = value
        self._size += 1

    def dequeue(self):
        if self._size == 0:
            raise IndexError("the queue is empty")
        value = self._slots[self._front]
        self._slots[self._front] = None
        self._front = (self._front + 1) % len(self._slots)
        self._size -= 1
        return value

    def _grow(self):
        old = self._slots
        ordered = [old[(self._front + i) % len(old)] for i in range(self._size)]
        self._slots = ordered + [None] * len(old)
        self._front = 0


jobs = RingQueue()
for name in ("a", "b"):
    jobs.enqueue(name)
print(jobs.dequeue())
for name in ("c", "d", "e"):
    jobs.enqueue(name)
print([jobs.dequeue() for _ in range(len(jobs))])
```

Output:
```text
a
['b', 'c', 'd', 'e']
```

`_grow` must put the items in order into the new array. Copying the array as it is would break the ring, because the part that went around would no longer follow the last place.

Keeping a **size** avoids a known puzzle. If you store only front and back, then front equal to back can mean "empty" or "full". Without a size, one place must always stay free.

A ring buffer with a **fixed** size is common in systems work: sound data, network packets, the last 1,000 log lines. When it is full, you choose: refuse new items, make the sender wait, or overwrite the oldest one.

### Deques

A **deque** (say "deck") allows adding and removing at **both** ends in O(1). It can act as a stack and as a queue. A ring buffer does this easily: to add at the front, move `front` one place back.

Python's `collections.deque` is a linked list of small arrays, so the ends are fast and reading from the middle is O(n).

```python
from collections import deque

recent = deque(maxlen=3)
for page in ("home", "shop", "cart", "pay"):
    recent.append(page)
print(list(recent))

line = deque([1, 2, 3, 4])
line.appendleft(0)
line.rotate(2)
print(line.popleft(), line.pop(), list(line))
```

Output:
```text
['shop', 'cart', 'pay']
3 2 [4, 0, 1]
```

With `maxlen`, a full deque drops an item from the other end. `rotate(2)` moves the last two items to the front.

| Task | Python | Java | C++ |
|---|---|---|---|
| queue or deque | `collections.deque` | `ArrayDeque` | `std::deque`, `std::queue` |
| queue between threads | `queue.Queue` | `LinkedBlockingQueue` | write it with a lock |

> `queue.Queue` in Python is for threads: its `get` waits until an item arrives. Inside a single thread, `deque` is simpler and faster.

### A queue from two stacks

This is a classic question. Use one stack for arriving items and one for leaving items. When the leaving stack is empty, pour the other one into it. That turns the order around, so the oldest item is on top.

```text
in: 1 2 3 (3 on top)    out: empty
pour                    out: 3 2 1 (1 on top)
dequeue -> 1            out: 3 2
enqueue 4               in: 4        out: 3 2
```

One dequeue can cost O(n), but each item is poured only once in its life. So it is pushed twice and popped twice, and the amortized cost is O(1). Do not pour while the leaving stack still has items, or the order breaks.

### Exercise

Write the class `StackQueue` with `enqueue` and `dequeue`, using only two lists and only `append` and `pop()`.

### Solution

```python
class StackQueue:
    def __init__(self):
        self._arriving, self._leaving = [], []

    def enqueue(self, value):
        self._arriving.append(value)

    def dequeue(self):
        if not self._leaving:
            while self._arriving:
                self._leaving.append(self._arriving.pop())
        if not self._leaving:
            raise IndexError("the queue is empty")
        return self._leaving.pop()


queue = StackQueue()
queue.enqueue(1)
queue.enqueue(2)
print(queue.dequeue())
queue.enqueue(3)
print(queue.dequeue(), queue.dequeue())
```

Output:
```text
1
2 3
```

The 3 waits in the arriving stack until 2 has left, so the order stays right.

### Key points

- A queue removes the oldest item first, and `pop(0)` on a list is the wrong tool for it.
- A ring buffer moves the front instead of the items, with `(front + size) % capacity`.
- A deque is fast at both ends and can replace both a stack and a queue.
- Two stacks make a queue with O(1) amortized operations.

### Questions

Question: How does a ring buffer tell a full queue from an empty one?
Answer: If only front and back are stored, both cases have front equal to back. Either keep the number of items as well, or always leave one place free, so that full means that the next back position would be the front.

Question: Build a queue from two stacks. What does an operation cost?
Answer: Push new items on one stack and pop from the other. When the second is empty, move everything over, which reverses the order. A single dequeue can be O(n), but each item is moved once, so it is O(1) amortized.

Question: A service reads jobs with `jobs.pop(0)` from a Python list and gets slower as the backlog grows. Why, and what do you change?
Answer: Removing the first item of a list moves all others, so each removal costs time in proportion to the backlog. With `collections.deque` and `popleft`, each removal is O(1). Nothing else in the program has to change much.

Question: What should a fixed ring buffer do when it is full?
Answer: That depends on the data. It can overwrite the oldest item, which fits logs and sensor values. It can refuse the new item or make the producer wait, which fits jobs that must not be lost. The choice should be written down, because losing data silently is hard to find.

## Monotonic stacks
Problem: you have the temperature of each day. For each day, how many days must you wait for a warmer one? The simple way looks forward from each day, which is O(n²) when the temperatures keep falling. A **monotonic stack** needs one pass.

"Monotonic" means that the values on the stack are kept in order: only falling, or only rising. The stack holds the items that still **wait for an answer**. A new item may be the answer for several of them. Those are popped, and then the new item waits itself.

### Next greater element

Take the temperatures 21, 19, 18, 22, 20. The stack holds the indexes of the days that wait for something warmer.

```text
day  temp   what happens                       waiting (temps)
0    21     nothing waits                      21
1    19     19 < 21, not warmer                21 19
2    18     18 < 19, not warmer                21 19 18
3    22     warmer than 18: day 2 waited 1
            warmer than 19: day 1 waited 2
            warmer than 21: day 0 waited 3     22
4    20     20 < 22, not warmer                22 20
end         22 and 20 never found one
```

The waiting temperatures always fall from bottom to top. If a warmer day came after a colder waiting one, the colder one would already have its answer.

```python
def days_to_wait(temperatures):
    result = [0] * len(temperatures)
    waiting = []
    for day, warmth in enumerate(temperatures):
        while waiting and temperatures[waiting[-1]] < warmth:
            earlier = waiting.pop()
            result[earlier] = day - earlier
        waiting.append(day)
    return result


print(days_to_wait([21, 19, 18, 22, 20]))
```

Output:
```text
[3, 2, 1, 0, 0]
```

There is a loop inside a loop, but each day is pushed once and popped at most once. So the total is O(n) time, and O(n) space for the stack. Store **indexes**, not values: you can always get the value from the index, but not the other way round.

### The four variants

| Question for each item | Stack from bottom to top | Pop while the top is |
|---|---|---|
| next greater on the right | falling | smaller than the new item |
| next smaller on the right | rising | greater than the new item |
| previous greater on the left | falling | not greater than the new item |
| previous smaller on the left | rising | not smaller than the new item |

For the "next" questions, the answer is given to an item when it is **popped**. For the "previous" questions, the answer is what remains on top just before the new item is **pushed**. Often one pass gives both, as in the next problem.

### The largest rectangle in a bar chart

Problem: bars of width 1 stand side by side. Find the largest rectangle that fits under them.

```text
heights 2 1 5 6 2 3

            #
         #  #
         #  #
         #  #     #
   #     #  #  #  #
   #  #  #  #  #  #        largest: height 5, bars 5 and 6, area 10
```

For each bar, ask how far a rectangle of exactly this height can reach. To the right it ends at the first lower bar. To the left it ends at the last lower bar before it. These are "next smaller" and "previous smaller", so keep a rising stack.

```python
def largest_rectangle(heights):
    best = 0
    rising = []
    for right, height in enumerate([*heights, 0]):
        while rising and heights[rising[-1]] >= height:
            top = heights[rising.pop()]
            left = rising[-1] if rising else -1
            best = max(best, top * (right - left - 1))
        rising.append(right)
    return best


print(largest_rectangle([2, 1, 5, 6, 2, 3]))
print(largest_rectangle([3, 3, 3]))
```

Output:
```text
10
9
```

When a bar is popped, the new bar is the first lower one on its right, and the bar below it on the stack is the first lower one on its left. The width is everything in between. The extra 0 at the end is lower than every bar, so it empties the stack and saves a second loop. The loop never reads `heights` at the extra place, because after the final 0 is pushed the loop is over.

With equal heights, the first of them that are popped get a width that is too small. The last one popped gets the full width, so the maximum is still right.

The same function solves "largest rectangle of ones in a matrix": treat each row as the ground of a bar chart whose bars grow while the cells above are 1.

### Removing digits

Monotonic stacks also build the smallest or largest sequence. Problem: remove k digits from a number so that the rest is as small as possible. A digit should go if a smaller digit follows it, because the place further left counts more.

```python
def smallest_number(digits, k):
    kept = []
    for digit in digits:
        while k and kept and kept[-1] > digit:
            kept.pop()
            k -= 1
        kept.append(digit)
    if k:
        kept = kept[:-k]
    return "".join(kept).lstrip("0") or "0"


print(smallest_number("1432219", 3), smallest_number("123", 1))
print(smallest_number("10200", 1))
```

Output:
```text
1219 12
200
```

For `"123"` no digit is larger than the next, so nothing is popped, and the last k digits must go. For `"10200"` leading zeros are cut off.

### How to recognize it

Look for the words "next", "previous", "nearest" or "how far until" together with "greater", "smaller", "warmer" or "taller". The slow solution looks left or right from each item. The stack avoids looking twice at items whose answer is already known.

### Exercise

`span[i]` is the number of days in a row, up to and including day i, on which the price was not higher than on day i. For `[100, 80, 60, 70, 60, 75, 85]` the result is `[1, 1, 1, 2, 1, 4, 6]`. Write `spans(prices)` in O(n).

### Solution

```python
def spans(prices):
    result, falling = [], []
    for day, price in enumerate(prices):
        while falling and prices[falling[-1]] <= price:
            falling.pop()
        previous_higher = falling[-1] if falling else -1
        result.append(day - previous_higher)
        falling.append(day)
    return result


print(spans([100, 80, 60, 70, 60, 75, 85]))
```

Output:
```text
[1, 1, 1, 2, 1, 4, 6]
```

This is "previous greater": the answer is read from the top just before the push. The `<=` belongs to "not higher": an equal price is part of the span, so it is popped.

### Key points

- A monotonic stack holds items that wait for an answer, in rising or falling order.
- Each item is pushed and popped at most once, so the whole pass is O(n).
- "Next" answers come at the pop, and "previous" answers are on top before the push.
- Store indexes, and decide on purpose between `<` and `<=`.

### Questions

Question: Why is the next-greater algorithm linear, although it has nested loops?
Answer: The inner loop only pops, and each index is pushed exactly once. So over the whole run there are at most n pops. The total work is O(n).

Question: How does the largest rectangle problem use a monotonic stack?
Answer: For each bar you need the first lower bar on both sides. A rising stack gives them: when a bar is popped, the new bar is the right border and the bar below it on the stack is the left border. The area is the height times the distance between the borders minus one.

Question: What does an extra bar of height 0 at the end do?
Answer: It is not higher than any bar, so it pops everything that is left on the stack. The bars that reach the end of the chart are then handled in the same loop. Without it, you need a second loop after the first.

Question: How do you decide between a rising and a falling stack?
Answer: Keep the items that still need an answer. If they wait for a greater value, smaller items get popped by it, and what remains falls from bottom to top. If they wait for a smaller value, the stack rises.

## Monotonic queues
Problem: a server records its load each second. For each block of k seconds in a row, report the highest load. Looking at each block costs O(n × k). For k = 3,600 this is far too slow.

A window moves one step at a time, so most of its items stay the same. For a sum we could add the new item and take away the old one. For a maximum that does not work: when the maximum leaves, we do not know the second largest. The answer is to keep all **candidates** for the maximum, and only these.

### Which items can still win?

Say the window holds a load of 4, and later a load of 7 arrives. The 4 leaves the window before the 7 does, and while both are inside, the 7 is larger. So the 4 can never be the maximum again. We can forget it.

That gives the rule. Before you add a new item at the back, remove all items from the back that are not larger. What remains is a queue whose values **fall** from front to back. The front is the maximum of the window. This is a **monotonic queue**. Because it removes at both ends, it needs a deque.

```text
loads 4 2 7 3 1 5, k = 3           queue (values)     maximum

read 4                             4
read 2    2 < 4, keep both         4 2
read 7    7 removes 2 and 4        7                  7
read 3                             7 3                7
read 1                             7 3 1              7
read 5    7 is too old: remove at the front
          5 removes 1 and 3        5                  5
```

```python
from collections import deque


def window_maximums(loads, k):
    candidates = deque()
    result = []
    for now, load in enumerate(loads):
        if candidates and candidates[0] == now - k:
            candidates.popleft()
        while candidates and loads[candidates[-1]] <= load:
            candidates.pop()
        candidates.append(now)
        if now >= k - 1:
            result.append(loads[candidates[0]])
    return result


print(window_maximums([4, 2, 7, 3, 1, 5], 3))
```

Output:
```text
[7, 7, 7, 5]
```

The queue holds indexes. An index tells you both the value and whether the item is too old. Only one item can become too old per step, so an `if` is enough at the front. Each index is added once and removed at most once, so the total is O(n). The queue never holds more than k items.

For the minimum, change the comparison to `>=`. Then the values rise from front to back.

### Compared with other methods

| Method | Time | Remark |
|---|---|---|
| look at each window | O(n × k) | fine for a tiny k |
| heap with old items skipped later | O(n log n) | easy, but slower |
| balanced tree with counts | O(n log k) | also gives the median and other ranks |
| monotonic queue | O(n) | only maximum or minimum |

A heap is a good first answer in an interview. Then say that a window only ever loses its oldest item, and that this special order makes the queue possible.

### Longest window with a limited spread

Problem: find the longest range in which the largest and the smallest value differ by at most `limit`. This joins two ideas: a sliding window with two moving ends, and two monotonic queues that give the maximum and the minimum of the window.

```python
from collections import deque


def longest_calm_range(values, limit):
    high, low = deque(), deque()
    left = best = 0
    for right, value in enumerate(values):
        while high and values[high[-1]] < value:
            high.pop()
        while low and values[low[-1]] > value:
            low.pop()
        high.append(right)
        low.append(right)
        while values[high[0]] - values[low[0]] > limit:
            left += 1
            if high[0] < left:
                high.popleft()
            if low[0] < left:
                low.popleft()
        best = max(best, right - left + 1)
    return best


print(longest_calm_range([10, 1, 2, 4, 7, 2], 5))
```

Output:
```text
4
```

The answer is the range 2, 4, 7, 2: its largest value is 7, its smallest is 2. When the spread is too large, the left border moves on, and an index that falls out of the window is removed from the front of its queue. The queues never become empty here, because the newest index is always in both.

### In dynamic programming

The same queue speeds up formulas of the form "best[i] = value[i] + the maximum of the last k results". Example: you walk along numbered stones, you may jump at most k stones forward, and you want the largest sum of the stones you step on. For each stone you need the maximum over the last k results, and that is a sliding window over an array that you build at the same time.

```python
from collections import deque


def best_jump_sum(stones, k):
    best = [0] * len(stones)
    window = deque()
    for place, value in enumerate(stones):
        if window and window[0] < place - k:
            window.popleft()
        best[place] = value + (best[window[0]] if window else 0)
        while window and best[window[-1]] <= best[place]:
            window.pop()
        window.append(place)
    return best[-1]


print(best_jump_sum([1, -1, -2, 4, -7, 3], 2))
```

Output:
```text
7
```

The path is 1, -1, 4, 3. Without the queue, the cost is O(n × k). With it, the cost is O(n).

> The order of the steps matters: remove old items, use the front, then remove weaker items at the back, then add. If you use the front before you remove old items, you may read a value from outside the window.

### Exercise

A chart shows the lowest price of the last three days for each day. For the first days it uses the days that exist. For `[5, 3, 4, 6, 7, 2]` the result is `[5, 3, 3, 3, 4, 2]`. Write it with a monotonic queue.

### Solution

```python
from collections import deque


def lowest_of_last(prices, k):
    rising = deque()
    result = []
    for day, price in enumerate(prices):
        while rising and prices[rising[-1]] >= price:
            rising.pop()
        rising.append(day)
        if rising[0] <= day - k:
            rising.popleft()
        result.append(prices[rising[0]])
    return result


print(lowest_of_last([5, 3, 4, 6, 7, 2], 3))
```

Output:
```text
[5, 3, 3, 3, 4, 2]
```

The queue rises from front to back, so the front is the minimum. The result is stored for every day, not only from day k - 1 on, and that covers the first days.

### Key points

- A monotonic queue keeps only the items that can still become the maximum or minimum of a window.
- A new item removes all weaker items at the back, and items that are too old leave at the front.
- Each index enters and leaves once, so a pass is O(n) for any window size.
- Two queues give the maximum and the minimum of a window whose ends both move.

### Questions

Question: How do you find the maximum of every window of size k in O(n)?
Answer: Keep a deque of indexes whose values fall from front to back. For each new item, drop the front if it left the window, drop all smaller values at the back, and add the new index. The front is the maximum, and each index enters and leaves at most once.

Question: Why may you throw away a smaller item when a larger one arrives after it?
Answer: The smaller one is older, so it leaves the window first. As long as it is in the window, the larger one is there too. So it can never be the maximum again.

Question: What is the difference between a monotonic stack and a monotonic queue?
Answer: Both keep their values in order by removing weaker items at the back. The stack removes only there and answers questions about the next or previous greater item. The queue also removes at the front, because old items leave the window, and it answers questions about the best item in a moving window.

Question: Could you solve the window maximum with a heap, and what would it cost?
Answer: Yes. Push pairs of value and index, and when the top is too old, pop it before you read it. Items that are too old may stay in the heap until they reach the top, so the heap can hold n items and the time is O(n log n). The deque needs O(n) time and O(k) space.
