---
title: Binary search in all its forms
level: basic
---

## Binary search for a value and for a border
You look for one value in a list. If the list has no order, you must look at every item, which is a **linear search** in O(n). If the list is sorted, you can do much better. Look at the middle item. If it is too small, the value cannot be in the left half, so drop that half. If it is too large, drop the right half. Every step halves what is left. A million items need about 20 steps.

```python
def find(items, target):
    low, high = 0, len(items) - 1
    while low <= high:
        middle = (low + high) // 2
        print("low", low, "high", high, "looks at", items[middle])
        if items[middle] == target:
            return middle
        if items[middle] < target:
            low = middle + 1
        else:
            high = middle - 1
    return -1


numbers = [3, 8, 15, 21, 42, 50, 61]
print(find(numbers, 42))
print(find(numbers, 10))
```

Output:
```text
low 0 high 6 looks at 21
low 4 high 6 looks at 50
low 4 high 4 looks at 42
4
low 0 high 6 looks at 21
low 0 high 2 looks at 8
low 2 high 2 looks at 15
-1
```

The invariant is: if the target is in the list, its position is between low and high, both included. The middle has been checked, so it leaves the range in both cases. This is why the code uses `middle + 1` and `middle - 1`. The loop runs while the range has at least one item, so the condition is `low <= high`. When low passes high, nothing is left.

### Search for a border instead

Exact search is too weak for many problems. With duplicates it returns any of the equal items. And often you want "the first item that is at least x", even if x itself is missing. A better picture covers all these cases.

Think of a yes or no question about each position, such as "is `items[i] >= x`?". In a sorted list the answers look like this:

```text
position   0      1      2      3      4
item       2      4      4      7      9
>= 4 ?     no     yes    yes    yes    yes
```

All the no answers come first, then all the yes answers. A list of answers like this is called **monotonic**. Binary search finds the border, the first yes. This version is the one to learn by heart.

```python
def first_true(low, high, check):
    while low < high:
        middle = (low + high) // 2
        if check(middle):
            high = middle
        else:
            low = middle + 1
    return low


items = [2, 4, 4, 7, 9]
print(first_true(0, len(items), lambda i: items[i] >= 4))
print(first_true(0, len(items), lambda i: items[i] > 4))
print(first_true(0, len(items), lambda i: items[i] >= 100))
```

Output:
```text
1
3
5
```

The invariant: everything left of low is a no, and everything from high on is a yes. A yes at the middle may be the first yes, so high becomes middle and not `middle - 1`. A no cannot be the answer, so low moves past it. When low and high meet, they stand on the first yes. If there is no yes, the result is the initial high, which is the length of the list.

The two calls for 4 have names. The **lower bound** is the first position with an item `>= x`. The **upper bound** is the first position with an item `> x`. Their difference is the number of times x occurs.

### The bisect module

Python has both in the standard library. Use them in real code, and in an interview when you are not asked to write the search itself.

```python
from bisect import bisect_left, bisect_right, insort

ages = [18, 21, 21, 21, 40]
low, high = bisect_left(ages, 21), bisect_right(ages, 21)
print("first", low, "after last", high, "count", high - low)
insort(ages, 30)
print(ages)
people = [("Ana", 18), ("Ben", 21), ("Cleo", 40)]
print(bisect_left(people, 21, key=lambda p: p[1]))
```

Output:
```text
first 1 after last 4 count 3
[18, 21, 21, 21, 30, 40]
1
```

| Question about a sorted list | Position |
|---|---|
| first item >= x | `bisect_left(a, x)` |
| first item > x | `bisect_right(a, x)` |
| last item < x | `bisect_left(a, x) - 1` |
| last item <= x | `bisect_right(a, x) - 1` |
| is x present | `i < len(a) and a[i] == x` with `i = bisect_left(a, x)` |

`insort` finds the place in O(log n), but inserting still shifts items, which is O(n).

### The usual mistakes

- **An endless loop.** With `low < high` and `low = middle`, a range of two items never shrinks, because the middle is rounded down to low. If you need `low = middle`, round up: `(low + high + 1) // 2`.
- **Mixed styles.** `low <= high` belongs to a range with both ends included, and `low < high` with `high = middle` belongs to the border form. Pick one per function.
- **An unsorted list.** The search gives a wrong answer without any error.
- **Overflow.** In languages with fixed size integers, `low + high` can be too large. Write `low + (high - low) / 2` there. Python integers do not overflow.

If you search only once in unsorted data, a linear search is cheaper than sorting first. If you search many times, sort once, or use a set when you only need to know whether a value is present. Binary search wins when you also need order: the next larger value, a range, or a count of smaller items.

### Exercise

Write `closest(items, x)` for a sorted list that is not empty. It returns the item with the smallest distance to x, and the smaller one if two are equally close. `closest([1, 5, 9], 7)` returns 5. Use O(log n) steps.

### Solution

```python
from bisect import bisect_left


def closest(items, x):
    i = bisect_left(items, x)
    if i == 0:
        return items[0]
    if i == len(items):
        return items[-1]
    before, after = items[i - 1], items[i]
    return before if x - before <= after - x else after


print(closest([1, 5, 9], 7), closest([1, 5, 9], 0), closest([1, 5, 9], 8))
```

Output:
```text
5 1 9
```

The closest item is one of the two neighbors of the border. The two early returns handle the cases where one neighbor does not exist.

### Key points

- Each step halves the range, so the cost is O(log n), but the data must be sorted.
- Border form: `low < high`, `high = middle` on yes, `low = middle + 1` on no. The result is the first yes.
- Lower bound is the first item >= x, upper bound is the first item > x, and their difference counts x.
- With `low = middle` you must round the middle up, or the loop may never end.

### Questions

Question: Why do the lines set low to middle + 1 and high to middle - 1 in the exact search, and not just to middle?
Answer: The middle was already checked, so it can leave the range. If a limit stayed at middle, a range of one or two items might never shrink, and the loop would not end.

Question: How do you count how often a value occurs in a sorted list of n items in O(log n)?
Answer: Find the lower bound, the first position with an item that is at least x, and the upper bound, the first position with an item greater than x. The count is the difference. Finding one occurrence and walking left and right would be O(n) when all items are equal.

Question: Your binary search hangs on a list with two items. What do you check first?
Answer: Whether the range shrinks in every branch. The common cause is `low = middle` with a middle that is rounded down, because then low stays the same. Round up or change the form of the loop.

Question: When is a hash set a better choice than binary search?
Answer: When you only ask whether a value is present, because a set answers in O(1) on average and the data does not need to be sorted. Binary search is better when you need order, such as the next larger value or the number of items in a range.

## Search rotated lists, peaks and grids
Binary search does not need a list that is sorted from end to end. It needs a question whose answer lets you throw away half of the range safely. This lesson shows four cases where that question is less obvious. In each one, first find the reason why a half can be dropped, and then write the loop.

### The smallest item of a rotated list

Take a sorted list without duplicates and move some items from the front to the back: `[4, 6, 7, 9, 1, 2]`. Such a list is **rotated**. It consists of two rising parts, and every item of the first part is larger than every item of the second. Where does the second part begin?

Compare the middle with the last item. If the middle is larger, it is in the first part, so the smallest item is to its right. Otherwise the middle is in the second part, and it may be the smallest itself. That is the border form with the question "is `items[i] <= items[-1]`?".

```python
def rotation_start(items):
    low, high = 0, len(items) - 1
    while low < high:
        middle = (low + high) // 2
        if items[middle] > items[high]:
            low = middle + 1
        else:
            high = middle
    return low


for items in ([4, 6, 7, 9, 1, 2], [1, 2, 3], [2, 1]):
    print(items, "starts at", rotation_start(items))
```

Output:
```text
[4, 6, 7, 9, 1, 2] starts at 4
[1, 2, 3] starts at 0
[2, 1] starts at 1
```

Comparing with the first item instead fails for a list that is not rotated at all, which is the usual bug here. If the list can hold duplicates, `items[middle] == items[high]` tells you nothing, and you can only drop one item with `high -= 1`. The worst case is then O(n), and no method can avoid that.

### Find a value in a rotated list

At least one of the two halves around the middle is always sorted. In a sorted half you can check with two comparisons whether the target lies inside. If yes, go there. If not, go to the other half.

```python
def find_rotated(items, target):
    low, high = 0, len(items) - 1
    while low <= high:
        middle = (low + high) // 2
        if items[middle] == target:
            return middle
        if items[low] <= items[middle]:
            if items[low] <= target < items[middle]:
                high = middle - 1
            else:
                low = middle + 1
        elif items[middle] < target <= items[high]:
            low = middle + 1
        else:
            high = middle - 1
    return -1


items = [4, 6, 7, 9, 1, 2]
print([find_rotated(items, x) for x in (9, 2, 4, 5)])
```

Output:
```text
[3, 5, 0, -1]
```

The condition `items[low] <= items[middle]` needs the equals sign, because low and middle are the same position when two items are left. You can also find the start of the rotation first and then search one of the two sorted parts, which is longer but easier to explain.

### Any peak in an unsorted list

A **peak** is an item that is larger than its neighbors. Suppose that neighbors are never equal and that you may return any peak. The list is not sorted, and still O(log n) is possible. Compare the middle with its right neighbor. If the values rise, there must be a peak on the right: either the values keep rising until the end, and the last item is a peak, or they fall at some point, and there is a peak where they turn. If the values fall, the same argument holds for the left side with the middle included.

```python
def find_peak(items):
    low, high = 0, len(items) - 1
    while low < high:
        middle = (low + high) // 2
        if items[middle] < items[middle + 1]:
            low = middle + 1
        else:
            high = middle
    return low


print(find_peak([1, 3, 2, 5, 8, 7]), find_peak([1, 2, 3]), find_peak([5]))
```

Output:
```text
4 2 0
```

The list `[1, 3, 2, 5, 8, 7]` has peaks at positions 1 and 4, and the function returns one of them. It does not find the highest item in general. That needs all n items, unless the list only rises and then only falls.

### Sorted grids

If every row of a grid is sorted, and each row starts after the end of the row above, the grid is one long sorted list. Position i is in row `i // width` and column `i % width`, and normal binary search works in O(log(rows * columns)).

If the rows and the columns are sorted, but the rows overlap, that trick fails. Start in the top right corner. All items to the left are smaller, and all items below are larger. So every comparison removes a whole column or a whole row, which gives O(rows + columns).

```python
def in_grid(grid, target):
    row, column = 0, len(grid[0]) - 1
    while row < len(grid) and column >= 0:
        value = grid[row][column]
        if value == target:
            return True
        if value > target:
            column -= 1
        else:
            row += 1
    return False


grid = [[1, 4, 7], [2, 5, 8], [6, 9, 12]]
print(in_grid(grid, 6), in_grid(grid, 3))
```

Output:
```text
True False
```

The top left corner does not work, because both directions lead to larger values, and nothing can be dropped.

### A list of unknown length

Sometimes you can read position i, but you do not know the end, for example in a remote log. Double a limit until the item there is too large: 1, 2, 4, 8 and so on. Then search between the last two limits. This is **exponential search**. It costs O(log p), where p is the position of the answer, so it is also good when the answer is near the front.

### Exercise

You have two sorted lists. Find the median of all their items in O(log n) steps, without merging. Hint: choose how many items of the shorter list belong to the lower half, and search for the right number. `median([1, 3], [2, 7])` returns 2.5.

### Solution

```python
def median(a, b):
    if len(a) > len(b):
        a, b = b, a
    half = (len(a) + len(b) + 1) // 2
    low, high = 0, len(a)
    while low < high:
        i = (low + high) // 2
        if a[i] >= b[half - i - 1]:
            high = i
        else:
            low = i + 1
    i, j = low, half - low
    lower = max(a[i - 1 : i] + b[j - 1 : j])
    if (len(a) + len(b)) % 2:
        return lower
    return (lower + min(a[i : i + 1] + b[j : j + 1])) / 2


print(median([1, 3], [2, 7]), median([5], [1, 2, 3, 4]), median([], [8]))
```

Output:
```text
2.5 3 8
```

If the lower half takes i items from a, it takes `half - i` from b. Taking one more item from a is right as long as `a[i]` is smaller than the last item taken from b. That question goes from yes to no once, so binary search finds the border. The lower half then ends with the larger of the two last items, and for an even total you also need the smallest item of the upper half. The slices give an empty list at the borders, so no special values are needed.

### Key points

- Binary search needs a safe reason to drop half of the range, not a fully sorted list.
- In a rotated list, compare the middle with the last item to find the start.
- One half of a rotated list is always sorted, and a sorted half tells you if the target is inside.
- Walking toward the higher neighbor always leads to a peak.
- In a grid with sorted rows and columns, start at the top right corner for O(rows + columns).

### Questions

Question: Why does binary search work for finding a peak although the list is not sorted?
Answer: If the right neighbor is larger, a peak must exist on the right side, because the values either rise until the end or turn somewhere. The same holds for the left side when the values fall. So one half always contains an answer, and the other can be dropped.

Question: How do duplicates change the search in a rotated list?
Answer: When the items at the middle and at the end are equal, you cannot tell which part the middle is in. You can only remove one item at the border and go on, so the worst case becomes O(n), for example for a list of equal items with one different value.

Question: Why do you start in the top right corner of a grid with sorted rows and columns?
Answer: From there one direction makes values smaller and the other makes them larger. So each comparison removes a full row or column. In the top left corner both directions lead to larger values, and a comparison removes nothing.

Question: How would you search a sorted log when you do not know how many entries it has?
Answer: Read positions 1, 2, 4, 8 and so on until an entry is past the target or missing. Then do a binary search between the last two positions. The cost is O(log p) for an answer at position p.

## Binary search on the answer
Some problems ask for the smallest or largest number that makes something possible: the smallest ship, the slowest speed, the largest distance. Computing that number directly is hard. But if somebody gives you a number, it is easy to check whether it works. And when a number works, every larger one works too. Then the answers no, no, no, yes, yes are monotonic, and you can search for the border as in a sorted list. No list exists here. You search in the range of possible answers.

### How to recognize it

- The task asks for "the minimum X so that ..." or "the maximum X so that ...", often as "minimize the largest" or "maximize the smallest".
- You can write a function that checks one value of X in about O(n).
- If X works, then X + 1 works as well, or the other way around.

The template has three parts: a lowest and a highest possible answer, the check, and the border search from the earlier lesson.

### Smallest capacity

Packages must be shipped in the given order within a number of days. Each day the ship takes the next packages up to its capacity. What is the smallest capacity that is enough?

The check is a simple simulation: fill the ship each day as far as possible and count the days. The capacity must be at least the heaviest package. The sum of all weights always works, because everything goes on one day.

```python
def days_needed(weights, capacity):
    days, load = 1, 0
    for weight in weights:
        if load + weight > capacity:
            days += 1
            load = 0
        load += weight
    return days


def smallest_capacity(weights, days):
    low, high = max(weights), sum(weights)
    while low < high:
        middle = (low + high) // 2
        works = days_needed(weights, middle) <= days
        print(f"capacity {middle}: {'yes' if works else 'no'}")
        if works:
            high = middle
        else:
            low = middle + 1
    return low


print(smallest_capacity([4, 2, 7, 3, 5, 1], 3))
```

Output:
```text
capacity 14: yes
capacity 10: yes
capacity 8: no
capacity 9: yes
9
```

The cost is the cost of the check times the number of steps: O(n log(sum of weights)). Compare the general problem "split a list into k parts so that the largest part sum is as small as possible". It is the same problem in other words, and so are painting boards with k workers and giving out books to k readers.

### Largest smallest distance

Now the direction is reversed. You have positions on a line, and you want to place k antennas so that the smallest distance between two of them is as large as possible. If distance 5 is possible, then 4 is possible too. So the answers are yes, yes, yes, no, and you look for the last yes. The check places antennas greedily from the left, each at the first position that is far enough.

```python
def can_place(positions, count, distance):
    placed, last = 1, positions[0]
    for position in positions[1:]:
        if position - last >= distance:
            placed += 1
            last = position
    return placed >= count


def largest_distance(positions, count):
    positions = sorted(positions)
    low, high = 0, positions[-1] - positions[0]
    while low < high:
        middle = (low + high + 1) // 2
        if can_place(positions, count, middle):
            low = middle
        else:
            high = middle - 1
    return low


print(largest_distance([1, 2, 8, 4, 9], 3))
```

Output:
```text
3
```

A yes at the middle may be the last yes, so low stays there, and the middle must be rounded up. Without the `+ 1`, the range of two values would never shrink. If you do not want to learn two templates, search for the first no with the first template and subtract one.

### Counting as a check

What is the k-th smallest product in a multiplication table with 3 rows and 3 columns? You could sort all products. For a table of 30,000 by 30,000 this is too much. Ask instead: how many products are at most x? Row i contributes `min(x // i, columns)`. The count grows with x, so the first x with a count of at least k is the answer.

```python
def kth_in_table(rows, columns, k):
    low, high = 1, rows * columns
    while low < high:
        x = (low + high) // 2
        if sum(min(x // i, columns) for i in range(1, rows + 1)) >= k:
            high = x
        else:
            low = x + 1
    return low


print([kth_in_table(3, 3, k) for k in range(1, 10)])
```

Output:
```text
[1, 2, 2, 3, 3, 4, 6, 6, 9]
```

The result is always a number that is really in the table, although the search tries all whole numbers. At a number that is not in the table, the count is the same as at the number before, so it cannot be the first one that reaches k.

### Answers that are not whole numbers

For a real number, such as a square root, there is no "middle + 1". Halve the range a fixed number of times instead. Each round adds one bit of precision, so 60 to 100 rounds are enough for normal ranges.

```python
def square_root(x):
    low, high = 0.0, max(1.0, x)
    for _ in range(100):
        middle = (low + high) / 2
        if middle * middle < x:
            low = middle
        else:
            high = middle
    return high


print(round(square_root(2), 6), round(square_root(0.25), 6))
```

Output:
```text
1.414214 0.5
```

A loop with the condition `high - low > 1e-9` can run forever for large values, because neighboring floating point numbers may be further apart than that. For x below 1, the root is larger than x, so the upper limit must be at least 1.

If a function first falls and then rises, and you want its lowest point, there is no yes or no border in the values. For whole numbers, search for the first x where `f(x + 1) >= f(x)`. For real numbers, **ternary search** compares two points inside the range and drops the third next to the worse one. Both need strict falling and rising, without flat steps in between.

### The usual mistakes

- The check is not monotonic. Say aloud why a larger value also works.
- The lower limit is too low. A capacity below the heaviest package makes the simulation above count wrong.
- The upper limit is too small, so that the true answer is outside.

### Exercise

Workers print pages. Worker i needs `times[i]` minutes per page. All work at the same time. Write `minutes_for(times, pages)`, the smallest whole number of minutes in which all pages are printed. `minutes_for([2, 3], 5)` returns 6.

### Solution

```python
def minutes_for(times, pages):
    low, high = 0, min(times) * pages
    while low < high:
        middle = (low + high) // 2
        if sum(middle // time for time in times) >= pages:
            high = middle
        else:
            low = middle + 1
    return low


print(minutes_for([2, 3], 5), minutes_for([7], 3))
```

Output:
```text
6 21
```

In t minutes, worker i finishes `t // times[i]` pages, and more minutes never give fewer pages. The fastest worker alone gives the upper limit. In 6 minutes the two workers print 3 + 2 pages.

### Key points

- Search the range of answers when checking one answer is easy and the answers go from no to yes once.
- "Minimize the largest" and "maximize the smallest" are strong hints.
- The cost is the cost of one check times the log of the range.
- For the last yes, set `low = middle` and round the middle up.
- For real numbers, run a fixed number of halvings.

### Questions

Question: How do you recognize that a problem can be solved by binary search on the answer?
Answer: It asks for the smallest or largest value that makes something possible, a single value is easy to check, and if one value works, all larger or all smaller values work too. Phrases like "minimize the maximum" are a typical sign.

Question: What is the cost of finding the smallest ship capacity, and why does it not depend on the sum directly?
Answer: It is O(n log S), where S is the range between the heaviest package and the sum. The search halves that range each time, and each check is one pass over the n packages. So even a huge sum adds only a few steps.

Question: Why does the search for the largest working value use a middle that is rounded up?
Answer: In that form a yes keeps the middle in the range with `low = middle`. When two values are left, a middle that is rounded down equals low, and the range would stay the same forever.

Question: Can the search for the k-th smallest product return a number that is not in the table?
Answer: No. The count of products up to x changes only at numbers that are in the table. So the first x whose count reaches k must be such a number.
