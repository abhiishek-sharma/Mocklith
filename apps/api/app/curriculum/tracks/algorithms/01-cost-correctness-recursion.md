---
title: Cost, correctness and recursion
level: basic
---

## Count the steps and name the growth
An **algorithm** is a finite list of exact steps that turns an input into the wanted output. Most problems have several algorithms that give the right answer, so you need a fair way to compare them. Measuring seconds is not enough, because the result depends on the machine, the language and the input that you happened to try. Instead you count the basic steps as a function of the input size n. A basic step is work that takes about the same time for any input: a comparison, an addition, one access to a list by index.

The programs in this course are Python 3 and need no extra packages. Save one in a file and start it with `python3`, or paste it into the Python shell, and change the input to see what happens. This one counts the steps of three ways to work through n items.

```python
def count_steps(n):
    one_loop = sum(1 for i in range(n))
    all_pairs = sum(1 for i in range(n) for j in range(i + 1, n))
    halving = 0
    left = n
    while left > 1:
        left //= 2
        halving += 1
    return one_loop, all_pairs, halving


for n in (8, 64, 512):
    print(n, count_steps(n))
```

Output:
```text
8 (8, 28, 3)
64 (64, 2016, 6)
512 (512, 130816, 9)
```

When n grows 8 times, the single loop grows 8 times, the pairs grow about 64 times, and the halving loop needs just 3 more steps. This shape of the growth is what matters for large inputs.

### Big O, Omega and Theta

**Big O** gives an upper limit for the growth. An algorithm is O(n²) if, from some size on, its steps stay below a constant times n². **Omega** gives a lower limit in the same way. **Theta** says that both limits have the same shape, so it describes the growth exactly. A single loop is Theta(n). It is also O(n²), which is true but not useful. In interviews people say Big O and mean the tight limit, so give the tightest one you can defend.

Two simplifications follow from the definition. Constant factors go away: 5n steps are O(n). Smaller terms go away: n² + 100n is O(n²), because n² wins when n is large.

### Read the cost from code

1. Steps that follow each other add up, and the largest part wins.
2. A loop multiplies the cost of its body by the number of rounds.
3. A loop that halves or doubles its variable has about log2(n) rounds.
4. A call costs what the function inside costs. `x in items` on a list is a hidden loop.
5. Two different inputs get two letters. A loop over a, then a loop over b, is O(a + b), not O(n).

A loop inside a loop is not always n². If the inner loop runs n, then n/2, then n/4 rounds, the total is below 2n. Count the total number of inner rounds instead of guessing from the indentation.

### Best, worst and average case

The same algorithm can do different amounts of work for different inputs of one size. A search from left to right may find the value at once or look at all n items. The **worst case** is a promise that always holds, so it is the default in interviews. The **average case** needs an assumption about which inputs are likely. Do not mix this up with O and Omega. You can give an upper and a lower limit for the worst case, and also for the best case.

### What the limits tell you

Most problems state how large the input can be. A simple program does very roughly 10^7 basic steps per second in Python and 10^8 to 10^9 in a compiled language. So the limit on n tells you which growth is fast enough.

| Largest n | Growth that usually fits | Typical ideas |
|---|---|---|
| 10 | O(n!) | try every order |
| 20 | O(2^n) | subsets, bitmask |
| 100 to 300 | O(n³) | three loops, interval tables |
| 2,000 to 5,000 | O(n²) | all pairs, two-string tables |
| 10^5 to 10^6 | O(n log n) | sorting, heap, binary search |
| 10^7 | O(n) | one pass, windows, counting |
| 10^18 | O(log n) | halving, fast power, formula |

Work backwards from this table. If n is 10^5, all pairs would be 5 * 10^9 steps, so you know that you must sort, use a hash map or search by halving before you write a line.

> Big O hides constants on purpose. For 20 items, a simple O(n²) method often beats a clever O(n log n) one. Say this when somebody asks which one you would ship.

### Exercise

Give the tight growth of each function in terms of n, the length of `items`, and explain it in one sentence.

```python
def first(items):
    for i in range(len(items)):
        for j in range(10):
            use(items[i], j)


def second(items):
    step = 1
    while step < len(items):
        for item in items:
            use(item, step)
        step *= 2


def third(items):
    for i in range(len(items)):
        if items[i] in items[:i]:
            return True
    return False
```

### Solution

`first` is O(n). The inner loop always has 10 rounds, which is a constant.

`second` is O(n log n). The outer loop doubles `step`, so it has about log2(n) rounds, and each round walks over all n items.

`third` is O(n²) in the worst case, although you see one loop. The slice `items[:i]` copies i items, and `in` scans them, so the total is 1 + 2 + ... + (n - 1), which is about n²/2.

### Key points

- Count basic steps as a function of n, drop constants and smaller terms, and keep the shape.
- O is an upper limit, Omega a lower limit, and Theta means that both match.
- Count the total rounds of nested loops, because nesting alone does not prove n².
- Use one letter for each independent input, as in O(a + b).
- The limit on n in the problem tells you which growth is fast enough.

### Questions

Question: Is it correct to say that a single loop over n items is O(n²)?
Answer: It is true but not helpful, because Big O is only an upper limit and n stays below n². The tight statement is Theta(n), or O(n) in everyday speech. In an interview you should give the tightest limit that you can justify.

Question: What is the difference between the worst case and Big O?
Answer: The worst case says which input of size n you look at, the one that costs the most. Big O says how you describe a growth function, as an upper limit. You can give a Big O for the best, average or worst case.

Question: The input has up to 200,000 numbers. What does this tell you before you think about the problem?
Answer: Comparing all pairs would need about 2 * 10^10 steps, which is too slow. So you look for O(n log n) or O(n), which points to sorting, a heap, a hash map, a sliding window or binary search.

Question: Method A is O(n²) and method B is O(n log n), but A is faster in your test with 20 items. How can both be true?
Answer: Big O describes growth for large inputs and leaves out constant factors. A may do less work per step, so it wins for small inputs, and B wins once the input is large enough.

## Memory, amortized cost and hash maps
Time is not the only cost. **Space complexity** counts how much extra memory an algorithm needs as n grows. Usually you do not count the input itself, and you say whether you count the output. A few variables are O(1). A copy of the list is O(n). A table of all pairs is O(n²). Recursion uses memory too, because every open call keeps a frame on the call stack.

Time and memory can often be exchanged. If you store what you have already computed or seen, you do not need to compute or search for it again. The most common tool for this is the **hash map**, which is `dict` in Python. It finds a value by its key in O(1) on average.

### Remember what you have seen

Take this problem: find two positions in a list whose numbers add up to a target. The simple way tries all pairs in O(n²). Now turn the question around. When you stand at the number 9 and the target is 16, only a 7 can help you. So ask: have I seen a 7 before?

```python
def pair_with_sum(numbers, target):
    position = {}
    for index, number in enumerate(numbers):
        missing = target - number
        if missing in position:
            return position[missing], index
        position[number] = index
    return None


print(pair_with_sum([4, 7, 1, 9], 16))
print(pair_with_sum([8, 1], 16))
```

Output:
```text
(1, 3)
None
```

The order inside the loop matters. You check first and store afterwards. If you stored first, the 8 in the second call would find itself and be used twice. The cost is O(n) time and O(n) memory.

The question "have I seen this before?" comes in many forms. You can count items, find duplicates, or group items that share a **key**. For groups, the skill is to choose a key that is equal exactly for the items that belong together. Words that use the same letters have the same sorted letters:

```python
from collections import defaultdict


def group_by_letters(words):
    groups = defaultdict(list)
    for word in words:
        groups["".join(sorted(word))].append(word)
    return list(groups.values())


print(group_by_letters(["tea", "tan", "eat", "nat", "bat"]))
```

Output:
```text
[['tea', 'eat'], ['tan', 'nat'], ['bat']]
```

### Longest run of consecutive numbers

Given `[10, 4, 20, 1, 3, 2]`, the longest run of consecutive values is 1, 2, 3, 4. Sorting gives O(n log n). With a set you get O(n). Only start counting at a number that begins a run, which means that the number before it is missing.

```python
def longest_run(numbers):
    present = set(numbers)
    best = 0
    for number in present:
        if number - 1 in present:
            continue
        end = number
        while end + 1 in present:
            end += 1
        best = max(best, end - number + 1)
    return best


print(longest_run([10, 4, 20, 1, 3, 2]))
```

Output:
```text
4
```

There is a loop in a loop, but the inner one runs only for the first number of a run. Every number is passed at most once there, so the total is O(n). Without the `continue`, one long run would cost O(n²).

### Amortized cost

A Python list keeps some free space at its end. Most appends just fill a free place. When the space is full, the list moves to a larger block and copies everything, which costs O(n) for that one append. Because the block grows by a factor and not by a fixed amount, such copies are rare. Compare both ways to grow:

```python
def copies(appends, grow):
    capacity, size, copied = 1, 0, 0
    for _ in range(appends):
        if size == capacity:
            copied += size
            capacity = grow(capacity)
        size += 1
    return copied


print("double:", copies(1000, lambda c: c * 2))
print("add 10:", copies(1000, lambda c: c + 10))
```

Output:
```text
double: 1023
add 10: 49600
```

With doubling, 1000 appends cause about 1000 copies, so one append costs a constant number of steps when you spread the total over all of them. This is the **amortized** cost: O(1) per append. It is not an average over random inputs. It is a promise about the total of any long sequence of operations. One single append can still be slow, which matters if your program must always answer within a fixed time.

### Costs hidden in everyday Python

| Operation | Cost |
|---|---|
| `items[i]`, `items.append(x)`, `items.pop()` | O(1), append amortized |
| `items.insert(0, x)`, `items.pop(0)` | O(n), because all items shift |
| `x in items`, `items.index(x)`, `min(items)` | O(n) |
| `items[a:b]` | O(b - a), a copy |
| `d[key]`, `key in d`, `key in some_set` | O(1) on average, O(n) in the worst case |
| `sorted(items)` | O(n log n) |
| `queue.append(x)`, `queue.popleft()` on a deque | O(1) |
| `text += piece` in a loop | can be O(n²) in total, so use `"".join(pieces)` |

A key must be hashable, so a list cannot be a key, but a tuple of numbers can. Hashing a long string also costs time that grows with its length.

> When you use a hash map, say "O(1) on average". The worst case is O(n) per operation, when many keys collide.

### Exercise

Write `first_unique(text)`. It returns the position of the first letter that occurs exactly once, or -1. `first_unique("noon tin")` returns 5, the letter t. Use O(n) time.

### Solution

```python
from collections import Counter


def first_unique(text):
    count = Counter(text)
    for index, letter in enumerate(text):
        if count[letter] == 1 and letter != " ":
            return index
    return -1


print(first_unique("noon tin"), first_unique("abab"))
```

Output:
```text
5 -1
```

One pass counts and a second pass looks up. Two passes are still O(n). A call to `text.count(letter)` inside the loop would be O(n²).

### Key points

- Space complexity counts extra memory, and the call stack of a recursion is part of it.
- A hash map turns "search for it again" into an O(1) lookup on average, for O(n) memory.
- Check before you store, or an item can be matched with itself.
- Amortized cost spreads a rare expensive step over many cheap ones and holds for every sequence.
- `pop(0)`, `in` on a list, and slices are hidden loops.

### Questions

Question: Why do you check for the missing number before you store the current one in the pair problem?
Answer: If you store first, a number that is exactly half of the target finds itself and is used twice. Checking first makes sure that the partner comes from an earlier position.

Question: What is the difference between amortized O(1) and average O(1)?
Answer: Amortized cost is a guarantee about the total of a long sequence of operations, divided by their number, for any input. Average cost depends on assumptions about random input or random hashing, so an unlucky input can break it.

Question: A loop calls `queue.pop(0)` on a Python list with n items until it is empty. What does it cost, and how do you fix it?
Answer: Each `pop(0)` shifts all remaining items, so the loop costs O(n²). A `collections.deque` with `popleft()` removes the first item in O(1), and the whole loop becomes O(n).

Question: In the longest run problem, why is the nested loop still linear?
Answer: The inner loop starts only at numbers that have no number right before them. So each run is walked once, from its first value, and the inner rounds together are at most n.

## Prove it with invariants and small cases
A test shows that a program works for the inputs that you tried. An interviewer, and a later user, will find the input that you did not try. You need a short argument that covers all inputs. For loops, the standard tool is the **loop invariant**: a statement that is true before the loop and stays true after every round. When the loop ends, the invariant together with the end condition must give the result that you want.

An argument with an invariant has four parts.

1. **Start.** The statement is true before the first round.
2. **Keep.** If it is true before a round, it is true after that round.
3. **End.** When the loop stops, the statement implies the right answer.
4. **Progress.** Some whole number gets smaller in every round and cannot go below zero, so the loop does stop.

This is the same idea as a proof by induction: the first case, then the step from one case to the next.

### An invariant in action

You want to compute base to the power exponent without exponent many multiplications. The idea: squaring the base and halving the exponent does not change the value, as in 3^10 = 9^5. When the exponent is odd, move one factor into the result first.

```python
def power(base, exponent):
    result = 1
    b, e = base, exponent
    while e > 0:
        assert result * b ** e == base ** exponent
        if e % 2 == 1:
            result *= b
            e -= 1
        b *= b
        e //= 2
        print("result", result, "b", b, "e", e)
    return result


print(power(3, 10))
```

Output:
```text
result 1 b 9 e 5
result 9 b 81 e 2
result 9 b 6561 e 1
result 59049 b 43046721 e 0
59049
```

The invariant is: `result * b ** e` equals the wanted value. At the start, result is 1, b is the base and e is the exponent, so it holds. If e is odd, one factor b moves from the power to the result, and the product stays the same. Squaring b while halving an even e does not change `b ** e` either. The loop ends with e = 0, where `b ** e` is 1, so result is the answer. For progress, e is a whole number that shrinks in each round. It is at least halved, so the loop has O(log exponent) rounds.

While you develop, you can put the invariant into an `assert`, as above. Remove it later if it is expensive.

### Find the invariant before you write

You do not need a formal proof in an interview. You need one clear sentence about what each variable means at the top of the loop. Some useful examples:

- "`best` is the largest value among the first i items."
- "Everything left of `write` is finished and correct."
- "If the target is in the list, it is between low and high, both included."

Most mistakes by one position come from a variable whose meaning changes in the middle of the code. When you are unsure whether a line needs `<` or `<=`, or `i` or `i + 1`, go back to the sentence, and it will tell you.

### Check against a slow version

The second tool is a **brute force check**. Write the simplest version that is clearly right, even if it is slow. Then compare both on every small input. Bugs that exist at all almost always show up on tiny inputs, and a small counterexample is easy to study.

Here is a function that should return the second largest different value. It looks fine.

```python
from itertools import product


def second_largest(items):
    first = second = None
    for x in items:
        if first is None or x > first:
            first = x
        elif second is None or x > second:
            second = x
    return second


def slow(items):
    values = sorted(set(items))
    return values[-2] if len(values) > 1 else None


def first_difference():
    for size in range(1, 5):
        for items in product(range(3), repeat=size):
            if second_largest(items) != slow(items):
                return items, second_largest(items), slow(items)


print(first_difference())
```

Output:
```text
((0, 0), 0, None)
```

The check finds a failing input with only two items: two equal values. The code takes the second 0 as the second largest value. If you fix only that, the next run finds `(0, 1)`: when a new maximum arrives, the old maximum must move to `second`. The right loop is this:

```python
def second_largest(items):
    first = second = None
    for x in items:
        if first is None or x > first:
            first, second = x, first
        elif x != first and (second is None or x > second):
            second = x
    return second


print(second_largest([4, 9, 9, 7]), second_largest([5, 5]))
```

Output:
```text
7 None
```

The invariant is now easy to say: `first` and `second` are the two largest different values of the part read so far. Both branches keep it true.

### Inputs to try by hand

When there is no time for a checker, run through this list: empty input, one item, two items, all items equal, already sorted, sorted backwards, negative numbers and zero, the answer at the first or last position, and no answer at all.

> For larger inputs, compare the fast and the slow version on many random cases. Fix the seed of the random generator, so that you can repeat a failure.

### Exercise

This loop should tell whether a list is sorted in rising order: `for i in range(len(a)): if a[i] > a[i + 1]: return False`, then `return True`. Say what is wrong, state the invariant of a correct version, and write it.

### Solution

The last round reads `a[len(a)]`, which does not exist, so a sorted list raises an IndexError. The correct loop stops one position earlier. Its invariant is: before round i, the items at positions 0 to i are in rising order.

```python
def is_sorted(a):
    for i in range(len(a) - 1):
        if a[i] > a[i + 1]:
            return False
    return True


print(is_sorted([1, 2, 2, 5]), is_sorted([1, 3, 2]), is_sorted([]))
```

Output:
```text
True False True
```

At the end i has covered every neighboring pair, so all positions are in order. For an empty list, `range(-1)` has no rounds, and True is right.

### Key points

- An invariant is true before the loop, stays true in each round, and gives the answer at the end.
- Show progress too: a whole number that shrinks and has a lower limit.
- Decide in one sentence what each variable means at the top of the loop.
- Compare with a simple slow version on all tiny inputs to find a small counterexample.

### Questions

Question: What must you show to prove a loop correct with an invariant?
Answer: The invariant holds before the first round, each round keeps it true, and together with the end condition it gives the wanted result. You also show that the loop ends, for example because a whole number gets smaller each round and cannot go below zero.

Question: All your unit tests pass. Why might you still want an argument for correctness?
Answer: Tests cover only the inputs that you chose, and mistakes often sit in cases that you did not think of. An invariant or an exchange argument covers every input. It also helps you to write the borders right the first time.

Question: How do you find a bug in a fast solution when you have no failing example?
Answer: Write a slow version that is clearly right and compare both on all small inputs, for example all lists of up to four values from 0 to 2. The first difference is a tiny counterexample that you can trace by hand.

Question: Why does the power function with squaring need only O(log e) rounds?
Answer: Every round divides the exponent by two, and a possible subtraction of one happens before. A number can be halved only about log2(e) times before it reaches zero.

## Recursion and the call stack
A **recursive** function solves a problem by calling itself on a smaller version of the problem. It fits data that contains itself, such as folders inside folders, trees, and nested lists. It also fits problems where the first step leaves a smaller problem of the same kind.

Every recursive function needs two parts. The **base case** is so small that you can answer it directly. The **recursive case** makes at least one call with a smaller input and uses its answer. If the base case is missing, or if a call does not get closer to it, the calls never end.

```python
def total_size(folder):
    size = 0
    for item in folder.values():
        if isinstance(item, dict):
            size += total_size(item)
        else:
            size += item
    return size


disk = {"a.txt": 10, "photos": {"b.jpg": 200, "old": {"c.jpg": 50}}}
print(total_size(disk))
```

Output:
```text
260
```

Here the base case is a folder without subfolders: the loop adds file sizes and makes no further call.

### How to write one

Do not try to follow all the calls in your head. Use this method:

1. Say in one sentence what the function returns for any valid input.
2. Answer the smallest input directly.
3. Assume that the call works for smaller inputs, and use its answer to build yours.
4. Check that every call really gets smaller.

Step 3 feels like cheating, but it is a proof by induction. If the smallest case is right, and every case is right when the smaller ones are, then all are right.

A classic example is the tower puzzle. You have n disks of different sizes on rod A, and you want to move them to rod C. You may move one disk at a time, and a larger disk may never lie on a smaller one. Trust the function for n - 1 disks: move the upper n - 1 disks out of the way, move the largest disk, and move the n - 1 disks on top of it.

```python
def tower(n, source, target, spare, moves):
    if n == 0:
        return
    tower(n - 1, source, spare, target, moves)
    moves.append(source + target)
    tower(n - 1, spare, target, source, moves)


moves = []
tower(3, "A", "C", "B", moves)
print(len(moves), moves)
```

Output:
```text
7 ['AC', 'AB', 'CB', 'AC', 'BA', 'BC', 'AC']
```

The number of moves M follows M(n) = 2 * M(n - 1) + 1, which gives 2^n - 1. For 3 disks that is 7.

### What happens in memory

Each call gets its own **frame** on the call stack. The frame holds the parameters, the local variables and the place to return to. A frame is removed when its call returns. So the memory of a recursion depends on its greatest **depth**, and the time depends on the total number of calls. This print shows the difference between the way down and the way back:

```python
def countdown(n, depth=0):
    print("  " * depth + f"enter {n}")
    if n > 1:
        countdown(n - 1, depth + 1)
    print("  " * depth + f"leave {n}")


countdown(3)
```

Output:
```text
enter 3
  enter 2
    enter 1
    leave 1
  leave 2
leave 3
```

Work that you write before the recursive call happens on the way down. Work after it happens on the way back, when the answers of the smaller parts are ready.

Python stops a recursion that is too deep with a `RecursionError`. The default limit is 1000 frames. You can raise it with `sys.setrecursionlimit`, but the safe answer for deep data is a loop.

### Replace recursion with your own stack

Every recursion can be written as a loop with a list that stores the open work. The list lives in ordinary memory, so its depth is not a problem.

```python
def total_size(folder):
    size = 0
    waiting = [folder]
    while waiting:
        for item in waiting.pop().values():
            if isinstance(item, dict):
                waiting.append(item)
            else:
                size += item
    return size


disk = {}
for _ in range(50_000):
    disk = {"file": 1, "sub": disk}
print(total_size(disk))
```

Output:
```text
50000
```

The recursive version would fail on this folder, which is 50,000 levels deep. If the last action of a function is its own call, this is called **tail recursion**, and some languages turn it into a loop for you. Python does not.

### When the calls repeat themselves

Two calls per call are not a problem by themselves. They are a problem when the same inputs come back again and again. The direct version of the Fibonacci numbers, `fib(n - 1) + fib(n - 2)`, computes `fib(n - 2)` twice, `fib(n - 3)` three times, and so on. The number of calls grows exponentially. The cure is to save results, which is the start of dynamic programming in a later chapter.

> When you state the cost of a recursion, give both numbers: total calls times work per call for time, and the greatest depth for memory.

### Exercise

Write a recursive `flatten(items)` that turns a nested list into a flat one. `flatten([1, [2, [3, 4]], [], 5])` returns `[1, 2, 3, 4, 5]`. What is its depth?

### Solution

```python
def flatten(items):
    flat = []
    for item in items:
        if isinstance(item, list):
            flat.extend(flatten(item))
        else:
            flat.append(item)
    return flat


print(flatten([1, [2, [3, 4]], [], 5]))
```

Output:
```text
[1, 2, 3, 4, 5]
```

The function returns a flat list for any nested list, so the result of the inner call can be added directly. The depth of the calls equals the nesting depth, 3 here. A value is copied once per level, so the time is O(items * depth). Passing one shared result list down would avoid the copies.

### Key points

- A recursion needs a base case and calls that get closer to it.
- Trust the call for the smaller input, and only think about how to use its answer.
- Time is the total work of all calls, and memory is the greatest depth.
- Python limits the depth to about 1000 by default and does not remove tail calls, so use your own stack for deep data.

### Questions

Question: A recursive function works for small inputs but crashes for a very deep structure. Why, and what can you do?
Answer: Every open call keeps a frame on the call stack, and a deep structure uses up the allowed depth. Rewrite the function as a loop that keeps the open work in its own list, which lives in normal memory.

Question: What is the space complexity of a recursion that makes two calls, each on half of the input?
Answer: The stack holds only one path of open calls at a time, so the depth is O(log n), although the total number of calls is O(n). Any extra lists that each call creates come on top.

Question: How do you know that a recursive function ends?
Answer: You name a size that gets smaller with every call and that reaches the base case, such as the length of the list or the height of the tree. If one path makes a call with the same size, the function may run forever.

Question: What is the difference between work before the recursive call and work after it?
Answer: Work before the call happens on the way down, from the whole problem to the parts. Work after it happens on the way back, when the answers of the smaller parts are known. Computing the height of a tree needs the second kind.

## Divide and conquer and the master theorem
**Divide and conquer** is a form of recursion with three steps. Divide the problem into smaller parts of the same kind, solve each part, and combine the answers. It pays off when combining is cheaper than solving the whole problem directly. Merge sort, quicksort, binary search and fast multiplication all have this form.

### Write the cost as a recurrence

The cost of such a function is described by a **recurrence**, an equation that uses the cost of smaller inputs. If a problem of size n is split into a parts of size n/b, and dividing and combining costs f(n), then

```text
T(n) = a * T(n / b) + f(n)
```

To solve it, draw the calls as a tree and add the work level by level. Take T(n) = 2 T(n/2) + n:

```text
level 0:  1 problem  of size n      work n
level 1:  2 problems of size n/2    work n
level 2:  4 problems of size n/4    work n
...
level log2(n): n problems of size 1 work n
```

Every level costs n, and there are log2(n) + 1 levels, so the total is O(n log n).

### The three cases

From level to level, the number of problems grows by the factor a, and their size shrinks by b. The bottom level has n^(log_b a) problems. The **master theorem** compares this number with f(n), the work at the top. Whichever is larger by a real power of n decides the total.

| Case | Condition | Result |
|---|---|---|
| The bottom wins | f(n) grows slower than n^(log_b a) | O(n^(log_b a)) |
| All levels are equal | f(n) grows like n^(log_b a) | O(n^(log_b a) * log n) |
| The top wins | f(n) grows faster | O(f(n)) |

In the first and third case, slower and faster must mean by a factor n^c for some c > 0. The third case also needs the work to shrink by a constant factor per level, which is true for ordinary functions such as n².

| Recurrence | Example | Result |
|---|---|---|
| T(n/2) + 1 | binary search | O(log n) |
| T(n/2) + n | quickselect with perfect halves | O(n) |
| 2 T(n/2) + 1 | visit every node of a balanced tree | O(n) |
| 2 T(n/2) + n | merge sort | O(n log n) |
| 3 T(n/2) + n | fast multiplication | O(n^1.585) |
| 4 T(n/2) + n | simple multiplication by halves | O(n²) |

The theorem needs equal parts that shrink by a factor. It says nothing about T(n) = T(n - 1) + n, which is quicksort with bad luck. There you add directly: n + (n - 1) + ... + 1 is O(n²). And T(n) = 2 T(n - 1) + 1 is O(2^n).

### Combine is where the work is

Take this problem: find the largest sum of neighboring items in a list. Split the list in the middle. The best part lies in the left half, or in the right half, or it crosses the middle. A crossing part is the best sum that ends at the middle plus the best sum that starts after it.

```python
from itertools import accumulate


def best_sum(items):
    if len(items) == 1:
        return items[0]
    middle = len(items) // 2
    left, right = items[:middle], items[middle:]
    crossing = max(accumulate(reversed(left))) + max(accumulate(right))
    return max(best_sum(left), best_sum(right), crossing)


print(best_sum([4, -6, 5, -1, 3, -9, 2]))
```

Output:
```text
7
```

`accumulate` gives the running sums, so its maximum is the best sum that starts at the first item. The crossing step costs O(n), so the recurrence is 2 T(n/2) + n and the total is O(n log n). A one-pass method in O(n) comes in the chapter on dynamic programming. Forgetting the crossing case is the typical mistake with this pattern.

### Fewer calls beat less combining

To multiply two long numbers digit by digit, you need n² small products. Split each number into a high and a low half: x = a * B + b and y = c * B + d. The product is `ac * B² + (ad + bc) * B + bd`. That needs four products of half size, which gives O(n²) again. But `ad + bc` equals `(a + b)(c + d) - ac - bd`, so three products are enough.

```python
def multiply(x, y):
    if x < 16 or y < 16:
        return x * y
    half = max(x.bit_length(), y.bit_length()) // 2
    a, b = x >> half, x & ((1 << half) - 1)
    c, d = y >> half, y & ((1 << half) - 1)
    high, low = multiply(a, c), multiply(b, d)
    mixed = multiply(a + b, c + d) - high - low
    return (high << (2 * half)) + (mixed << half) + low


print(multiply(123456789, 987654321) == 123456789 * 987654321)
```

Output:
```text
True
```

The shifts split the numbers in base two. Going from 4 calls to 3 lowers the power from log2(4) = 2 to log2(3), about 1.585. Python uses this method itself for very large integers.

### When it is the wrong tool

If the parts overlap, so that the same small problem comes back many times, divide and conquer repeats work, and you need dynamic programming. If combining costs as much as solving the whole problem, you gain nothing.

### Exercise

Solve these recurrences: (a) T(n) = 9 T(n/3) + n, (b) T(n) = T(2n/3) + 1, (c) T(n) = 3 T(n/4) + n, (d) T(n) = T(n - 2) + 1.

### Solution

(a) a = 9 and b = 3, so the bottom has n^2 problems. That beats n, so the result is O(n²).

(b) a = 1 and b = 3/2, so the bottom has n^0 = 1 problem. That equals the work of 1, so the levels are equal, and the result is O(log n).

(c) log_4(3) is about 0.79, so the top work n wins, and the result is O(n).

(d) The master theorem does not apply, because the size shrinks by subtraction. There are n/2 levels with work 1, so the result is O(n).

### Key points

- Divide, solve the parts, combine. The combine step often holds the real work.
- T(n) = a T(n/b) + f(n): compare n^(log_b a) with f(n).
- Equal work on all levels adds a factor log n.
- The theorem needs parts that shrink by a factor. For n - 1, add the levels directly.
- Overlapping parts call for dynamic programming instead.

### Questions

Question: Explain without a formula why merge sort is O(n log n).
Answer: Each level of the recursion splits all lists in half and merges them again, and merging touches all n items once. The lists reach length one after about log2(n) halvings. So there are log n levels with n work each.

Question: Why does replacing four recursive calls of half size by three change the growth, not just the constant?
Answer: The saving happens on every level, so it multiplies. After log2(n) levels there are 3^(log2 n) small problems, which is n^1.585, instead of 4^(log2 n), which is n².

Question: When can you not use the master theorem?
Answer: When the parts do not shrink by a constant factor, as in T(n - 1) + n, when the parts have different sizes, or when f(n) differs from the bottom work only by a small factor in the first or third case. Then you add up the recursion tree by hand.

Question: What is the recurrence of quicksort in its best and worst case?
Answer: With even splits it is T(n) = 2 T(n/2) + n, which is O(n log n). When every pivot is the smallest or largest item, it is T(n) = T(n - 1) + n, which is O(n²).
