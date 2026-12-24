---
title: Greedy choices and backtracking
level: intermediate
---

## Greedy choices and the exchange argument
A **greedy** algorithm builds an answer step by step. In each step it takes the option that looks best now, and it never goes back. Such code is short and fast. The danger is that a choice that looks good now can block a better answer later, and nothing in the code tells you. So a greedy solution always needs a reason.

### A greedy rule that fails

You pay an amount with as few coins as possible. The natural rule is to take the largest coin that fits. With the coins 1, 5 and 10 this works. With the coins 1, 3 and 4 it pays 6 as 4 + 1 + 1, but 3 + 3 needs only two coins. The rule depends on the coin set, so it is not a method for the general problem.

### A greedy rule that works

You have one room and a list of meetings with start and end. Fit in as many meetings as possible. Several rules look reasonable:

| Rule: take the meeting that ... | Result |
|---|---|
| starts first | fails: one that starts first can last all day |
| is shortest | fails: a short one can block two long ones |
| overlaps with the fewest others | fails, but the counterexample is large |
| ends first | always optimal |

```python
def most_meetings(meetings):
    chosen, free_from = [], 0
    for start, end in sorted(meetings, key=lambda m: m[1]):
        if start >= free_from:
            chosen.append((start, end))
            free_from = end
    return chosen


print(most_meetings([(0, 10), (1, 3), (3, 5), (4, 6), (6, 9)]))
```

Output:
```text
[(1, 3), (3, 5), (6, 9)]
```

### The exchange argument

How do you know that "ends first" is right? Use an **exchange argument**. It has three steps.

1. Take any best plan. Compare it with the greedy plan at the first point where they differ.
2. Replace the choice of the best plan by the greedy choice. Show that the plan is still valid and not worse.
3. Repeat. Step by step the best plan turns into the greedy plan and never gets worse. So the greedy plan is also a best plan.

For the meetings: let g be the meeting that ends first, and let a best plan begin with another meeting x. Then g ends no later than x. All other meetings of the plan start after x ends, so they also start after g ends. Replace x by g: nothing overlaps, and the number of meetings is the same.

### Swap two neighbors

When the answer is an order, compare two neighbors. A machine runs jobs one after another. Each job has a duration, and you want the smallest sum of finishing times. Which job goes first? Suppose that somewhere a job with duration a runs directly before one with duration b. Swapping them changes nothing for the others. The two finishing times are `t + a` and `t + a + b` before the swap, and `t + b` and `t + b + a` after it. So the swap helps exactly when b is smaller than a. The best order has no such pair, so it is sorted by duration.

If the jobs also have weights, the same calculation says: compare `a.time * b.weight` with `b.time * a.weight`. So sort by time divided by weight.

```python
def total_cost(jobs):
    clock = cost = 0
    for time, weight in jobs:
        clock += time
        cost += clock * weight
    return cost


jobs = [(3, 1), (1, 2), (4, 8)]
best = sorted(jobs, key=lambda job: job[0] / job[1])
print(best, total_cost(best), "input order costs", total_cost(jobs))
```

Output:
```text
[(1, 2), (4, 8), (3, 1)] 50 input order costs 75
```

You do not need to guess the sort key. The calculation with two neighbors gives it to you.

### Intervals once more

**Remove as few intervals as possible so that the rest does not overlap.** That is the number of intervals minus the most meetings that fit, so it is the same algorithm.

**Fewest points that touch every interval.** Sort by end. The interval that ends first needs a point. The best place for it is its very end, because a point further right touches everything that an earlier point touches and that is still open. Skip all intervals that this point touches, and repeat.

```python
def fewest_points(intervals):
    points = []
    for start, end in sorted(intervals, key=lambda i: i[1]):
        if not points or start > points[-1]:
            points.append(end)
    return points


print(fewest_points([(10, 16), (2, 8), (1, 6), (7, 12)]))
```

Output:
```text
[6, 12]
```

### Try to break your rule first

Before you search for a proof, spend a minute on small examples that could break the rule: ties, one very long item, two items that together beat one. If you can write a slow and safe solution, compare both on all small inputs, as in the first chapter. If the rule breaks, think of dynamic programming, which compares all choices instead of trusting one.

### Exercise

Children have a smallest cookie size that makes them happy, and you have cookies of given sizes. Each child gets at most one cookie. Write `happy(children, cookies)` with the most happy children, and give the exchange argument. `happy([1, 2, 3], [1, 1])` returns 1 and `happy([2, 7, 5], [6, 3, 1])` returns 2.

### Solution

```python
def happy(children, cookies):
    children = sorted(children)
    done = 0
    for cookie in sorted(cookies):
        if done < len(children) and cookie >= children[done]:
            done += 1
    return done


print(happy([1, 2, 3], [1, 1]), happy([2, 7, 5], [6, 3, 1]))
```

Output:
```text
1 2
```

The smallest cookie that is large enough goes to the child with the smallest need. If a best plan gives this cookie to another child, swap the two: the other child needs more, so it is no worse to serve the small need first. If the best plan gives the child a larger cookie, the smaller one also works and leaves the larger one free.

### Key points

- A greedy algorithm never goes back, so you must argue that its choice is safe.
- Exchange argument: replace the first different choice of a best plan by the greedy one, and show that it is not worse.
- For orders, swap two neighbors, and the calculation gives you the sort key.
- Choosing the most intervals without overlap means sorting by end.
- Look for a counterexample before you look for a proof.

### Questions

Question: Why is choosing the meeting that ends first safe, while choosing the shortest meeting is not?
Answer: Ending first leaves the room free as early as possible, so this meeting can replace the first meeting of any best plan without a conflict. A short meeting can lie across the border of two others that would both fit without it.

Question: How do you prove that a greedy algorithm is correct in an interview?
Answer: Take a best solution and look at the first choice that differs from yours. Show that you can replace it with the greedy choice without breaking a rule or making the result worse. Repeating this turns the best solution into yours.

Question: The interviewer asks for the fewest coins for an amount. Is greedy right?
Answer: Not for every coin set. With 1, 3 and 4 the largest coin first pays 6 with three coins, while 3 + 3 uses two. For general coins, use dynamic programming over the amounts.

Question: How do you find the right sort key when jobs have a duration and a weight?
Answer: Compare the cost of two neighboring jobs in both orders. The rest of the plan does not change, so the difference depends only on the two. It shows that job a goes first when a.time * b.weight is smaller than b.time * a.weight.

## Greedy with reach, regret and merging
Many greedy interview problems follow one of a few plans. This lesson shows four of them. For each one, look at the sentence that justifies it, because that sentence is what the interviewer wants to hear.

### Keep the farthest reach

A list tells you how far you may jump at most from each position. What is the smallest number of jumps to the last position? Think in rounds. With one jump you reach a range of positions. From all positions in that range, compute the farthest place that you can reach with one more jump. You do not decide which position you jump from. You only need to know that some position in the range gives the farthest reach.

```python
def fewest_jumps(reach):
    jumps = end = farthest = 0
    for i in range(len(reach) - 1):
        farthest = max(farthest, i + reach[i])
        if i == end:
            if farthest == i:
                return None
            jumps += 1
            end = farthest
    return jumps


print(fewest_jumps([2, 3, 1, 1, 4]), fewest_jumps([1, 0, 3]), fewest_jumps([0]))
```

Output:
```text
2 None 0
```

The invariant: every position up to `end` can be reached with `jumps` jumps. When i arrives at `end`, one more jump is needed. If the farthest reach is the position itself, you are stuck. The loop stops before the last position, because no jump is needed there.

### Drop a start that failed

Stations lie on a circular road. Station i gives `fuel[i]`, and the way to the next station costs `cost[i]`. From which station can you drive a full round with an empty tank at the start?

If the total fuel is less than the total cost, there is no answer. Otherwise drive from station 0 and watch the tank. Suppose that you start at s, and the tank first becomes negative on the way out of station f. Then no station between s and f can be a start either: you arrived there with a tank of zero or more, and even with that help you failed at f. So the next candidate is f + 1.

```python
def start_station(fuel, cost):
    if sum(fuel) < sum(cost):
        return None
    start = tank = 0
    for i in range(len(fuel)):
        tank += fuel[i] - cost[i]
        if tank < 0:
            start, tank = i + 1, 0
    return start


print(start_station([1, 2, 3, 4, 5], [3, 4, 5, 1, 2]))
print(start_station([2, 3], [3, 4]))
```

Output:
```text
3
None
```

One pass is enough. When the total is not negative, the last candidate must work: everything before it sums to a negative number, so the rest has enough surplus to pay for it.

### Take it now and regret later

Each course has a duration and a last day by which it must be finished. Take as many courses as possible, one at a time. Sort by deadline and accept each course. If the plan is now too long for the current deadline, throw out the longest course so far. A max-heap gives it to you.

```python
import heapq


def most_courses(courses):
    taken, days = [], 0
    for duration, deadline in sorted(courses, key=lambda c: c[1]):
        heapq.heappush(taken, -duration)
        days += duration
        if days > deadline:
            days += heapq.heappop(taken)
    return len(taken), sorted(-d for d in taken)


print(most_courses([(100, 200), (1000, 1250), (200, 1300), (2000, 3200)]))
print(most_courses([(5, 5), (4, 6), (2, 6)]))
```

Output:
```text
(3, [100, 200, 1000])
(2, [2, 4])
```

Why is it safe? Throwing out the longest course keeps the number of courses as high as before this step and makes the total time as short as possible. A plan with the same number of courses and less time is never worse for later courses. This pattern of a heap that lets you undo an earlier choice is called **greedy with regret**. It also solves "reach the goal with the fewest fuel stops": pass all stations, remember their fuel in a max-heap, and only when the tank is empty decide that you stopped at the best one.

### Merge the two smallest

You want to encode text with bits, and frequent letters should get short codes. No code may be the beginning of another one, so that the text can be read back. Such a **prefix code** is a binary tree with letters at the leaves. **Huffman's algorithm** builds the best one: take the two groups with the smallest counts, join them, and put the joined group back. Repeat until one group is left.

```python
import heapq
from collections import Counter


def code_lengths(text):
    heap = [(count, letter) for letter, count in Counter(text).items()]
    heapq.heapify(heap)
    length = dict.fromkeys(text, 0)
    while len(heap) > 1:
        count_a, a = heapq.heappop(heap)
        count_b, b = heapq.heappop(heap)
        for letter in a + b:
            length[letter] += 1
        heapq.heappush(heap, (count_a + count_b, a + b))
    return length


text = "aaaaabbcdd"
lengths = code_lengths(text)
print(lengths, "bits:", sum(lengths[letter] for letter in text))
```

Output:
```text
{'a': 1, 'b': 3, 'c': 3, 'd': 2} bits: 18
```

Each join moves the letters of both groups one level deeper, which adds one bit to their codes. The reason in short: in a best tree the two rarest letters can always be placed next to each other at the deepest level, because swapping a rare letter down and a frequent one up never adds bits. With two bits for each of the four letters, the text would need 20 bits.

The same rule answers "join ropes with the smallest total cost, where a join costs the sum of both lengths".

### Other rules worth knowing

- **Two passes.** Children in a row get candies, and a child with a higher rating than a neighbor must get more. Satisfy the left neighbors in one pass and the right neighbors in a second pass, and take the maximum.
- **Majority against the rest.** With tasks that need a pause, plan around the most frequent task, as in the heap lesson.
- **Highest digit first.** To make a number large, decide the most significant position first, because no later position can make up for it.

### Exercise

Cut a text into as many pieces as possible so that each letter appears in at most one piece. Write `pieces(text)`, which returns the lengths. `pieces("abacdced")` returns `[3, 5]`.

### Solution

```python
def pieces(text):
    last = {letter: i for i, letter in enumerate(text)}
    lengths, start, end = [], 0, 0
    for i, letter in enumerate(text):
        end = max(end, last[letter])
        if i == end:
            lengths.append(end - start + 1)
            start = i + 1
    return lengths


print(pieces("abacdced"), pieces("xyz"))
```

Output:
```text
[3, 5] [1, 1, 1]
```

A piece must reach at least to the last position of each letter in it. When i arrives at that border, you can close the piece, and closing as early as possible gives the most pieces. It is the reach pattern again.

### Key points

- Reach pattern: track the farthest place that is possible, and count a new round when you arrive at the current limit.
- If a start fails at f, no station between the start and f can work, so continue after f.
- Regret pattern: accept everything, and drop the worst item from a heap when a limit is broken.
- Huffman codes and rope joining always merge the two smallest groups.
- State the one sentence that makes the choice safe.

### Questions

Question: In the station problem, why can you skip all stations between the failed start and the point of failure?
Answer: You reached each of them with zero or more fuel in the tank and still failed at the same point. Starting there with an empty tank gives you at most as much fuel, so you would fail at that point too or even earlier.

Question: Why does Huffman's algorithm join the two groups with the smallest counts?
Answer: Each join adds one bit to all letters in the two groups. The letters that are joined early end up deepest in the tree and get the longest codes. Rare letters should have them, because they add the fewest bits in total.

Question: What does the heap do in a greedy algorithm with regret?
Answer: It keeps the choices that you have accepted and gives you the worst one quickly. When a limit is broken, you remove that one. So the plan always has the best possible size and the smallest total cost so far.

Question: What is the time complexity of the smallest number of jumps with the reach method, compared with dynamic programming over all earlier positions?
Answer: The reach method makes one pass, so it is O(n) with O(1) memory. The table over all earlier positions needs O(n²) in the worst case. Both are right, but reach uses the fact that all positions up to the limit are reachable.

## Backtracking for subsets, orders and combinations
Some problems ask for all possibilities: all subsets of a set, all orders of a list, all ways to pick numbers with a given sum. **Backtracking** builds the possibilities one choice at a time. Make a choice, go deeper, then undo the choice and try the next one. You can picture a tree. Each node is a partial answer, each edge is a choice, and the code walks through the tree depth first.

### The template

```text
def extend(state):
    if the partial answer is complete:
        save a copy
        return
    for each possible choice:
        if the choice is not allowed: continue
        make the choice
        extend(next state)
        undo the choice
```

For any problem, answer three questions. What are the choices in one step? When is an answer complete? When can you stop early?

### Subsets

A subset is described by which items it contains. To avoid finding the same subset twice, choose items only in rising position: after item i, only later items may follow. Every node of the tree is an answer, not only the leaves.

```python
def subsets(items):
    found, chosen = [], []

    def extend(start):
        found.append(chosen[:])
        for i in range(start, len(items)):
            chosen.append(items[i])
            extend(i + 1)
            chosen.pop()

    extend(0)
    return found


print(subsets(["a", "b", "c"]))
```

Output:
```text
[[], ['a'], ['a', 'b'], ['a', 'b', 'c'], ['a', 'c'], ['b'], ['b', 'c'], ['c']]
```

`chosen[:]` makes a copy. If you save `chosen` itself, all entries of the result are the same list, and at the end it is empty. This is the most common bug in backtracking.

There are 2^n subsets, and copying one costs up to n steps, so the time is O(n * 2^n). You cannot be faster than the size of the output.

### Orders

For a **permutation**, position does not limit the choice. Any item that is not used yet can come next. Mark used items instead of passing a start.

```python
def orders(items):
    items = sorted(items)
    found, chosen, used = [], [], [False] * len(items)

    def extend():
        if len(chosen) == len(items):
            found.append("".join(chosen))
            return
        for i, item in enumerate(items):
            if used[i] or (i > 0 and item == items[i - 1] and not used[i - 1]):
                continue
            used[i] = True
            chosen.append(item)
            extend()
            chosen.pop()
            used[i] = False

    extend()
    return found


print(orders("abc"))
print(orders("aba"))
```

Output:
```text
['abc', 'acb', 'bac', 'bca', 'cab', 'cba']
['aab', 'aba', 'baa']
```

The second part of the condition handles equal items. Without it, "aba" would give each order twice, once for each a. The rule is: use equal items only from left to right. If the equal item before this one is not used, skip this one. There are n! orders, so the time is O(n * n!).

### Combinations with a sum

Pick numbers with a given sum. Three small variants of the loop cover most interview questions:

| Variant | Next call | Skip rule |
|---|---|---|
| each number at most once | `extend(i + 1)` | none |
| each number as often as you like | `extend(i)` | none |
| input has duplicates, results must not | `extend(i + 1)` | skip if `i > start` and equal to the item before |

```python
def with_sum(numbers, target):
    numbers = sorted(numbers)
    found, chosen = [], []

    def extend(start, left):
        if left == 0:
            found.append(chosen[:])
            return
        for i in range(start, len(numbers)):
            if numbers[i] > left:
                break
            if i > start and numbers[i] == numbers[i - 1]:
                continue
            chosen.append(numbers[i])
            extend(i + 1, left - numbers[i])
            chosen.pop()

    extend(0, target)
    return found


print(with_sum([10, 1, 2, 7, 6, 1, 5], 8))
```

Output:
```text
[[1, 1, 6], [1, 2, 5], [1, 7], [2, 6]]
```

`i > start` allows the second 1 deeper in the tree, as in 1 + 1 + 6, but not as another first choice on the same level. Sorting has a second use: when one number is too large, all later ones are too, so `break` cuts the rest of the level. Cutting a branch early is called **pruning**.

### Choices that are not items

A choice can be anything. To build all valid texts with n pairs of brackets, the choices are an opening or a closing bracket. An opening one is allowed while fewer than n were used. A closing one is allowed while more are open than closed. With these two rules you never build an invalid text, so nothing has to be checked at the end.

```python
def brackets(pairs):
    found = []

    def extend(text, opened, closed):
        if closed == pairs:
            found.append(text)
            return
        if opened < pairs:
            extend(text + "(", opened + 1, closed)
        if closed < opened:
            extend(text + ")", opened, closed + 1)

    extend("", 0, 0)
    return found


print(brackets(3))
```

Output:
```text
['((()))', '(()())', '(())()', '()(())', '()()()']
```

There is no undo step here, because a new string is made for each call. Passing new values down is easier to get right. Changing one shared list is faster for long answers.

### When not to use it

If the task asks only for the number of ways, or for the best way, and not for the list of all ways, dynamic programming is usually much faster. Use backtracking when you need every answer, or when the rules are so mixed that partial results cannot be shared. In everyday Python, `itertools` has `combinations`, `permutations` and `product`.

### Exercise

On an old phone each digit stands for letters: 2 is "abc", 3 is "def", 4 is "ghi". Write `phone_words(digits)`, all letter texts for the digits, in order. `phone_words("23")` begins with "ad". An empty input gives an empty list. How many results are there?

### Solution

```python
KEYS = {"2": "abc", "3": "def", "4": "ghi"}


def phone_words(digits):
    found = []

    def extend(position, text):
        if position == len(digits):
            found.append(text)
            return
        for letter in KEYS[digits[position]]:
            extend(position + 1, text + letter)

    if digits:
        extend(0, "")
    return found


print(phone_words("23"), len(phone_words("234")))
```

Output:
```text
['ad', 'ae', 'af', 'bd', 'be', 'bf', 'cd', 'ce', 'cf'] 27
```

The choice in step i is one letter of digit i, so with three letters per digit there are 3^n results. The check for an empty input avoids a list with one empty text.

### Key points

- Choose, go deeper, undo. The undo step must mirror the choice exactly.
- Save a copy of the partial answer, not the list that you keep changing.
- Use a start index for subsets and combinations, and a used mark for orders.
- Sort first, and skip an equal item on the same level to avoid duplicate results.
- The time is at least the number of results times their length.

### Questions

Question: Your backtracking function returns a list of empty lists. What happened?
Answer: The code saved a reference to the one list that it changes all the time. After the last undo step this list is empty, and all entries of the result point at it. Save a copy, for example `chosen[:]`.

Question: How does the code for subsets differ from the code for permutations?
Answer: Subsets have no order, so each step may choose only items after the last chosen position, and every node is an answer. In a permutation every unused item can come next, so you keep used marks, and only full length answers count.

Question: How do you avoid duplicate combinations when the input has equal numbers?
Answer: Sort the numbers, and on each level of the tree skip a number that equals the one before it, if that one was already tried on this level. The condition is `i > start and numbers[i] == numbers[i - 1]`. Deeper levels may still use the second copy.

Question: Why is backtracking the wrong tool to count the ways to reach a sum with 500 coins?
Answer: It would walk through every single way, and their number can grow exponentially. The count only depends on the remaining sum and the coins that are left, so the same subproblems repeat. Dynamic programming solves each of them once.

## Backtracking under rules
Puzzles, timetables and assignments have many rules. You need one answer that follows all of them, or all such answers. The tree of choices is huge, so success depends on noticing early that a partial answer cannot work. This lesson shows how to check rules quickly, how to order the choices, and how to walk through a grid.

### Queens on a board

Put n queens on an n by n board so that no two are in the same row, column or diagonal. A board of 8 by 8 has more than four billion ways to choose 8 squares. Use the rules to make the tree small. Each row holds exactly one queen, so let step r choose the column in row r. The row rule is then always satisfied.

For the diagonals, look at the numbers. On a diagonal that goes down to the right, `row - column` is constant. On one that goes down to the left, `row + column` is constant. So three sets tell you in O(1) whether a square is free.

```python
def queens(n):
    columns, falling, rising = set(), set(), set()
    placed, found = [], []

    def extend(row):
        if row == n:
            found.append(placed[:])
            return
        for column in range(n):
            if (column in columns or row - column in falling
                    or row + column in rising):
                continue
            columns.add(column)
            falling.add(row - column)
            rising.add(row + column)
            placed.append(column)
            extend(row + 1)
            placed.pop()
            columns.remove(column)
            falling.remove(row - column)
            rising.remove(row + column)

    extend(0)
    return found


print(queens(4), [len(queens(n)) for n in range(1, 9)])
```

Output:
```text
[[1, 3, 0, 2], [2, 0, 3, 1]] [1, 0, 0, 2, 10, 4, 40, 92]
```

The answer `[1, 3, 0, 2]` means: the queen of row 0 is in column 1, the queen of row 1 is in column 3, and so on. Every line that adds something has a partner that removes it, in the same function. If you `return` between the two, the state is broken.

### Choose the hardest place first

In a number puzzle such as sudoku, each empty cell must get a digit that is not yet in its row, its column or its box. You may fill the cells in any order, and the order decides how large the tree is. Take the cell with the **fewest possible digits**. If a cell has none, you know at once that this branch is dead. If it has one, there is no guess at all.

This solver works for a small board of 4 by 4 with boxes of 2 by 2. For 9 by 9, only the numbers change.

```python
def solve(board, size=4, box=2):
    def options(r, c):
        used = set(board[r]) | {board[i][c] for i in range(size)}
        top, left = r // box * box, c // box * box
        for i in range(top, top + box):
            used |= set(board[i][left : left + box])
        return [d for d in range(1, size + 1) if d not in used]

    empty = [(r, c) for r in range(size) for c in range(size) if not board[r][c]]
    if not empty:
        return True
    r, c = min(empty, key=lambda cell: len(options(*cell)))
    for digit in options(r, c):
        board[r][c] = digit
        if solve(board, size, box):
            return True
        board[r][c] = 0
    return False


board = [[0, 2, 0, 0], [0, 0, 1, 0], [0, 1, 0, 0], [0, 0, 3, 0]]
print(solve(board))
print("\n".join(" ".join(map(str, row)) for row in board))
```

Output:
```text
True
1 2 4 3
4 3 1 2
3 1 2 4
2 4 3 1
```

This function looks for one answer, so it returns True as soon as the inner call succeeds, and then it does **not** undo the choice. Only a failed choice is undone. Compare that with the queens, where all answers are wanted, and every choice is undone.

### Walk through a grid

Does a word appear in a grid of letters, if you may step up, down, left and right and use each cell once? Start at every cell. The state is the cell and the position in the word. Mark a cell while it is part of the path, and restore it afterwards.

```python
def has_word(grid, word):
    rows, columns = len(grid), len(grid[0])

    def follow(r, c, i):
        if i == len(word):
            return True
        if not (0 <= r < rows and 0 <= c < columns) or grid[r][c] != word[i]:
            return False
        grid[r][c] = "#"
        steps = ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1))
        found = any(follow(a, b, i + 1) for a, b in steps)
        grid[r][c] = word[i]
        return found

    return any(follow(r, c, 0) for r in range(rows) for c in range(columns))


grid = [list("cats"), list("orde"), list("dine")]
print([has_word(grid, word) for word in ("cord", "seen", "dodo")])
```

Output:
```text
[True, True, False]
```

With L letters in the word, the time is at most O(cells * 3^L), because after the first step you never go back to the cell you came from. The mark must be removed when you leave the cell, since another path may need it. This is the difference to a normal graph search, where a visited node stays visited.

### Ways to make the tree smaller

- Check a rule when you make the choice, not when the answer is complete.
- Fill the most limited place first.
- Try promising options first when one answer is enough.
- Use symmetry. For the queens, solve only the left half of the first row and mirror the results.
- Keep a **bound**. When you look for the best answer, compute the best result that is still possible in this branch. If it cannot beat the best one found so far, leave. This is called **branch and bound**.
- If different paths lead to the same remaining problem, save its result. Then you are doing dynamic programming.

Pruning does not change the worst case in Big O. It changes what you can solve in practice. Say both in an interview.

### Exercise

Cut a text into parts that each read the same in both directions. Return all ways. `palindrome_cuts("aab")` returns `[["a", "a", "b"], ["aa", "b"]]`. What is the choice in each step?

### Solution

```python
def palindrome_cuts(text):
    found, parts = [], []

    def extend(start):
        if start == len(text):
            found.append(parts[:])
            return
        for end in range(start + 1, len(text) + 1):
            part = text[start:end]
            if part == part[::-1]:
                parts.append(part)
                extend(end)
                parts.pop()

    extend(0)
    return found


print(palindrome_cuts("aab"), len(palindrome_cuts("aaaa")))
```

Output:
```text
[['a', 'a', 'b'], ['aa', 'b']] 8
```

The choice is where the next part ends. A part that is not a palindrome is rejected at once, so no wrong cut is ever extended. For "aaaa" every cut is allowed, so there are 2^3 ways: each of the three gaps is cut or not.

### Key points

- Use the rules to shape the choices, such as one queen per row.
- Keep sets or marks, so that checking a rule costs O(1).
- Undo every change in the same function that made it, and do not undo when you return a found answer.
- Fill the place with the fewest options first.
- Pruning helps in practice, but the worst case stays exponential.

### Questions

Question: Why is backtracking often much faster than testing every full combination?
Answer: It checks partial answers and leaves a branch as soon as a rule is broken. That skips all full combinations that begin in this way, which can be almost all of them.

Question: In the word search, why must a cell be unmarked, while in a flood fill the visited mark stays?
Answer: The word search looks for a path, and a cell that is useless for one path can be needed by another. A flood fill only asks which cells can be reached, so one visit is enough. Leaving the mark in the word search would miss valid words.

Question: How do you check quickly whether a queen can stand on a square?
Answer: Keep three sets: used columns, used values of row minus column, and used values of row plus column. Each diagonal has one constant value, so three lookups in O(1) are enough.

Question: Your sudoku solver finds the solution but the board is empty at the end. What is the likely bug?
Answer: The code undoes the digit even when the inner call was successful. It must return True directly after success and reset the cell only when the inner call failed.
