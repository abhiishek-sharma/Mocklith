---
title: Prefix sums, intervals and monotonic stacks
level: intermediate
---

## Prefix sums and remembered totals
You have a list of daily sales, and many people ask: what was the total from day 3 to day 9? Adding the days for each question costs O(n) per question. A **prefix sum** list answers each question in O(1). Entry i holds the sum of the first i values. The sum of a part is then the difference of two entries.

```python
from itertools import accumulate

sales = [5, 2, 7, 1, 4]
prefix = [0, *accumulate(sales)]
print(prefix)


def total(first, last):
    return prefix[last + 1] - prefix[first]


print(total(1, 3), total(0, 4), total(2, 2))
```

Output:
```text
[0, 5, 7, 14, 15, 19]
10 19 7
```

The list has one entry more than the data and begins with 0, the sum of no items. This extra entry removes a special case: a part that begins at position 0 works like any other. `prefix[last + 1]` contains everything up to `last`, and `prefix[first]` contains everything before `first`.

Building the list costs O(n) time and memory. It fits data that does not change. If values change between questions, use a tree structure such as a Fenwick tree, which does both in O(log n).

### Count parts with a given sum

How many parts without gaps have the sum k? The numbers can be negative, so a sliding window does not work. Use the difference: a part that ends here has the sum k exactly when some earlier prefix equals `current - k`. So walk through the list, keep the running total, and remember in a hash map how often each earlier total occurred.

```python
from collections import defaultdict


def parts_with_sum(numbers, k):
    seen = defaultdict(int)
    seen[0] = 1
    current = count = 0
    for number in numbers:
        current += number
        count += seen[current - k]
        seen[current] += 1
        print(f"total {current:2}  looks for {current - k:2}  count {count}")
    return count


parts_with_sum([3, 4, -7, 7, 2], 7)
```

Output:
```text
total  3  looks for -4  count 0
total  7  looks for  0  count 1
total  0  looks for -7  count 1
total  7  looks for  0  count 3
total  9  looks for  2  count 3
```

The three parts are `[3, 4]`, `[3, 4, -7, 7]` and `[7]`. The entry `seen[0] = 1` stands for the empty prefix. Without it, parts that begin at position 0 are missed, which is the classic bug. As with the pair problem, look up first and store afterwards.

### The same idea in other clothes

The trick works for any running value where the difference of two prefixes describes the part between them. Learn to translate:

| Question | Running value | What to remember |
|---|---|---|
| number of parts with sum k | total | how often each total occurred |
| longest part with sum k | total | the first position of each total |
| parts with a sum divisible by m | total modulo m | how often each remainder occurred |
| longest part with as many zeros as ones | +1 for one, -1 for zero | the first position of each value |
| parts whose XOR is k | XOR of all items | how often each value occurred |

For "divisible by m", two prefixes with the same remainder have a difference that is a multiple of m. For "longest", store only the first position of a value, because the earliest start gives the longest part.

```python
def longest_balanced(bits):
    first_position = {0: -1}
    balance = best = 0
    for index, bit in enumerate(bits):
        balance += 1 if bit else -1
        if balance in first_position:
            best = max(best, index - first_position[balance])
        else:
            first_position[balance] = index
    return best


print(longest_balanced([1, 1, 0, 1, 0, 0, 0, 0]))
```

Output:
```text
6
```

The value 0 is seen "before the list" at position -1, so that a balanced part from the very beginning has the right length.

### Prefix and suffix together

Sometimes you need everything except one item. For each position, compute the product of all other numbers, without division. That is the product of everything to the left times the product of everything to the right. One pass from the left and one from the right are enough.

```python
def products_without_self(numbers):
    result = [1] * len(numbers)
    left = 1
    for i in range(len(numbers)):
        result[i] = left
        left *= numbers[i]
    right = 1
    for i in range(len(numbers) - 1, -1, -1):
        result[i] *= right
        right *= numbers[i]
    return result


print(products_without_self([2, 3, 4, 5]), products_without_self([0, 3, 4]))
```

Output:
```text
[60, 40, 30, 24] [12, 0, 0]
```

Dividing the full product by each number is shorter, but it fails when a number is zero. The same two passes work for maximums, for example to find the best price before a day and the best price after it. Sums can be subtracted, maximums cannot, so for maximums you need both directions.

### The usual mistakes

- Prefix lists without the leading zero, which leads to index errors at the left border.
- Forgetting the entry for the empty prefix in the hash map.
- Storing the last position instead of the first when the longest part is wanted.
- Overflow of the running total in languages with fixed size integers.

### Exercise

Write `split_position(numbers)`. It returns the first index where the sum of all numbers to the left equals the sum of all numbers to the right, or -1. The number at the index itself is in neither sum. `split_position([1, 7, 3, 6, 5, 6])` returns 3.

### Solution

```python
def split_position(numbers):
    total = sum(numbers)
    left = 0
    for index, number in enumerate(numbers):
        if left == total - left - number:
            return index
        left += number
    return -1


print(split_position([1, 7, 3, 6, 5, 6]), split_position([2, 1, -1]))
```

Output:
```text
3 0
```

The right sum is the total without the left part and without the number itself. So one running sum replaces a full prefix list, and the memory is O(1). In the second call the left sum is empty and the right sum is 0, so the answer is 0.

### Key points

- `prefix[i]` is the sum of the first i items, and a part from a to b has the sum `prefix[b + 1] - prefix[a]`.
- Running total plus hash map finds parts with a given sum in O(n), even with negative numbers.
- Always store the empty prefix first.
- For counts remember how often, and for the longest part remember the first position.
- For "all except this one", combine a pass from the left with a pass from the right.

### Questions

Question: Why does the hash map for counting parts with sum k start with the entry 0: 1?
Answer: It stands for the empty prefix before the first item. A part that starts at position 0 has a sum equal to the running total itself, so it needs an earlier prefix of 0. Without the entry all those parts are missed.

Question: When do you use prefix sums instead of a sliding window?
Answer: When the numbers can be negative or the sum must equal an exact value. A window needs the property that shrinking or growing changes the sum in one direction. Prefix sums with a hash map have no such condition.

Question: How do you count the parts of a list whose sum is divisible by m?
Answer: Keep the running total modulo m and count how often each remainder was seen, starting with one zero. Two prefixes with the same remainder enclose a part whose sum is a multiple of m, so add the earlier count at each step.

Question: Many range sum questions arrive, and single values also change. Is a prefix sum list still a good choice?
Answer: No, because one change forces an update of up to n entries. A Fenwick tree or a segment tree answers a question and handles a change in O(log n) each.

## Difference arrays and grid sums
The last lesson had fixed data and many questions. This lesson starts with the opposite: many changes to ranges, and one look at the end. Then it takes both ideas from a line to a grid.

### Many range updates

A hotel gets bookings such as "3 rooms from day 2 to day 5". After all bookings, you want the number of rooms in use per day. Adding 3 to every day of each range costs O(length) per booking. A **difference array** stores only where the level changes: add 3 at day 2, and take 3 away at day 6. The running sum of these changes gives the level for each day.

```python
from itertools import accumulate


def rooms_per_day(days, bookings):
    change = [0] * (days + 1)
    for first, last, rooms in bookings:
        change[first] += rooms
        change[last + 1] -= rooms
    print("change", change)
    return list(accumulate(change))[:days]


print(rooms_per_day(8, [(2, 5, 3), (0, 3, 1), (5, 7, 2)]))
```

Output:
```text
change [1, 0, 3, 0, -1, 2, -3, 0, -2]
[1, 1, 4, 4, 3, 5, 2, 2]
```

Each booking costs O(1), and the final pass costs O(days). The list has one extra place, so that a range that ends on the last day can still write its end mark. Forgetting this place, or writing the end mark at `last` instead of `last + 1`, are the usual mistakes.

The two tools undo each other. The prefix sums of the difference array give back the original values.

| Situation | Tool | Update | Question |
|---|---|---|---|
| values fixed, many range sums | prefix sums | none | O(1) |
| many range additions, then read all | difference array | O(1) | O(n) once |
| changes and questions mixed | Fenwick or segment tree | O(log n) | O(log n) |

### A small capacity problem

A car has `seats` free seats and drives along a road in one direction. Trips are given as (passengers, start, end). Passengers leave at `end`, so the seats are free again from there. Can the car serve all trips? The end mark is at `end` itself here, because the range does not include it.

```python
def can_drive(trips, seats):
    change = {}
    for passengers, start, end in trips:
        change[start] = change.get(start, 0) + passengers
        change[end] = change.get(end, 0) - passengers
    inside = 0
    for place in sorted(change):
        inside += change[place]
        if inside > seats:
            return False
    return True


print(can_drive([(2, 1, 5), (3, 3, 7)], 4), can_drive([(2, 1, 5), (3, 5, 7)], 4))
```

Output:
```text
False True
```

The places can be very large numbers, so a dictionary holds only the places where something changes. Sorting them makes the cost O(m log m) for m trips. It does not depend on the length of the road. This variant with sorted events is called a **sweep line**, and the next lesson uses it for intervals.

### Sums of rectangles

For a grid, `prefix[r][c]` is the sum of the rectangle from the top left corner to row r - 1 and column c - 1. To build it, add the entry above and the entry to the left. Their common part is then counted twice, so subtract it once.

```python
class GridSums:
    def __init__(self, grid):
        rows, columns = len(grid), len(grid[0])
        self.prefix = [[0] * (columns + 1) for _ in range(rows + 1)]
        p = self.prefix
        for r in range(rows):
            for c in range(columns):
                above, side = p[r][c + 1], p[r + 1][c]
                p[r + 1][c + 1] = grid[r][c] + above + side - p[r][c]

    def total(self, top, left, bottom, right):
        p = self.prefix
        full, above = p[bottom + 1][right + 1], p[top][right + 1]
        return full - above - p[bottom + 1][left] + p[top][left]


sums = GridSums([[1, 2, 3], [4, 5, 6], [7, 8, 9]])
print(sums.total(1, 1, 2, 2), sums.total(0, 0, 2, 2), sums.total(0, 2, 1, 2))
```

Output:
```text
28 45 9
```

For a question, start with the large rectangle, take away the part above and the part to the left, and add back the corner that was taken away twice. This rule, add and then correct what was counted twice, is called **inclusion and exclusion**. Building costs O(rows * columns), and each question costs O(1).

The extra row and column of zeros again remove all special cases at the border. If you write the class without them, you need four conditions in `total`.

### Rectangle updates

The difference idea also works in a grid. To add a value to a rectangle, change four corners: add at (top, left), subtract at (top, right + 1) and at (bottom + 1, left), and add again at (bottom + 1, right + 1). At the end, build the running sums along the rows and then along the columns.

### Rectangles with a given sum

How many rectangles in a grid have the sum k? Fix the top and the bottom row. Then add up each column between them, which turns the rectangle problem into the line problem of the last lesson: count the parts with sum k.

```python
from collections import defaultdict


def rectangles_with_sum(grid, k):
    count = 0
    for top in range(len(grid)):
        column_sums = [0] * len(grid[0])
        for bottom in range(top, len(grid)):
            seen = defaultdict(int, {0: 1})
            current = 0
            for c, value in enumerate(grid[bottom]):
                column_sums[c] += value
                current += column_sums[c]
                count += seen[current - k]
                seen[current] += 1
    return count


print(rectangles_with_sum([[0, 1, 0], [1, 1, 1], [0, 1, 0]], 0))
```

Output:
```text
4
```

The four corners are zero, and no larger rectangle has the sum 0. The cost is O(rows² * columns). Fixing two borders and solving the rest as a line is a useful step for many grid problems, such as the rectangle with the largest sum.

### Exercise

A row of lamps is off. Each command `(first, last)` switches all lamps in that range: on becomes off, and off becomes on. Write `lamps_on(n, commands)`, the number of lamps that are on at the end, in O(n + number of commands). `lamps_on(6, [(1, 4), (3, 5)])` returns 3.

### Solution

```python
def lamps_on(n, commands):
    change = [0] * (n + 1)
    for first, last in commands:
        change[first] ^= 1
        change[last + 1] ^= 1
    state = on = 0
    for i in range(n):
        state ^= change[i]
        on += state
    return on


print(lamps_on(6, [(1, 4), (3, 5)]), lamps_on(3, [(0, 2), (0, 2)]))
```

Output:
```text
3 0
```

A lamp is on when it was switched an odd number of times, so you can count modulo 2. XOR with 1 does exactly that. Lamps 1, 2 and 5 are on after the first call.

### Key points

- A difference array records only where a level changes, so a range update costs O(1).
- Put the end mark one place after the last included position, and give the list one extra place.
- Use a sorted dictionary of changes when positions are large.
- Rectangle sum: full minus above minus left plus corner.
- Fix two rows to turn a rectangle problem into a line problem.

### Questions

Question: When is a difference array better than a prefix sum list?
Answer: When there are many updates to ranges and you read the values only after all of them. Each update changes two entries. Prefix sums solve the opposite case, fixed values with many range questions.

Question: Why do you add the top left corner back when you compute a rectangle sum?
Answer: The part above and the part to the left are both subtracted, and they overlap in the rectangle at the top left corner. That overlap was subtracted twice, so it is added once.

Question: Bookings refer to dates over many years, but there are only a few thousand bookings. How do you find the busiest day?
Answer: Store only the changes: plus at the start and minus after the end, in a dictionary. Sort the dates and keep a running sum with its maximum. The cost is O(m log m) for m bookings and does not depend on the number of days.

Question: How do you find the rectangle with the largest sum in a grid?
Answer: Fix the top row and extend the bottom row step by step while adding up the columns. For each pair of rows, find the part with the largest sum in the list of column sums in linear time. The total is O(rows² * columns).

## Intervals and sweep lines
An **interval** has a start and an end: a meeting, a booking, a range of addresses. Interval problems look different on the surface, but almost all of them begin with the same move: sort. Then neighbors in the sorted list are the only ones that you must compare.

Before you write code, ask one question: do two intervals overlap when one ends exactly where the other begins? For meetings from 9 to 10 and from 10 to 11 the answer is usually no. For merging ranges of numbers it is often yes. This decides between `<` and `<=`.

Two intervals a and b overlap when `a.start < b.end` and `b.start < a.end`. It is easier to see when they do not: one ends before the other starts.

### Merge overlapping intervals

Sort by start. Go through the list and keep the last merged interval. If the next one starts before the last one ends, extend it. Otherwise it begins a new block.

```python
def merge(intervals):
    merged = []
    for start, end in sorted(intervals):
        if merged and start <= merged[-1][1]:
            merged[-1][1] = max(merged[-1][1], end)
        else:
            merged.append([start, end])
    return merged


print(merge([(6, 8), (1, 4), (3, 5), (10, 12), (11, 11)]))
```

Output:
```text
[[1, 5], [6, 8], [10, 12]]
```

The `max` is important. The interval (11, 11) lies inside (10, 12), and without `max` it would cut the end back to 11. Why is it enough to compare with the last block? All earlier blocks end before the last one starts, and the new interval starts even later. The cost is O(n log n) for the sort and O(n) for the pass.

### Insert into a sorted list

If the list is already sorted and has no overlaps, you can insert a new interval in O(n) without sorting again. Copy everything that ends before the new one starts. Merge everything that overlaps. Copy the rest.

```python
def insert(intervals, new):
    start, end = new
    before = [i for i in intervals if i[1] < start]
    after = [i for i in intervals if i[0] > end]
    for a, b in intervals[len(before) : len(intervals) - len(after)]:
        start, end = min(start, a), max(end, b)
    return [*before, (start, end), *after]


print(insert([(1, 2), (4, 6), (8, 10), (13, 15)], (5, 9)))
```

Output:
```text
[(1, 2), (4, 10), (13, 15)]
```

### How many at the same time

How many rooms do you need for a set of meetings? The answer is the largest number of meetings that run at one moment. Turn each meeting into two **events**: plus one at the start and minus one at the end. Sort the events by time and keep a running count. This is a **sweep line**: you move an imaginary line through time and stop only where something changes.

```python
def rooms_needed(meetings):
    events = []
    for start, end in meetings:
        events.append((start, 1))
        events.append((end, -1))
    running = most = 0
    for time, change in sorted(events):
        running += change
        most = max(most, running)
        print(time, "start" if change == 1 else "end", running)
    return most


print(rooms_needed([(9, 11), (10, 12), (11, 13)]))
```

Output:
```text
9 start 1
10 start 2
11 end 1
11 start 2
12 end 1
13 end 0
2
```

Look at the time 11. One meeting ends and another starts. Sorting pairs puts -1 before 1, so the room becomes free first, and two rooms are enough. If the ends counted as occupied, you would have to process starts first, with the key `(time, -change)`.

A second solution uses a heap of end times. Sort by start. For each meeting, if the earliest end is not later than its start, reuse that room, otherwise open a new one. Use this version when you must also say which room each meeting gets.

```python
import heapq


def assign_rooms(meetings):
    busy, rooms, plan = [], 0, []
    for start, end in sorted(meetings):
        if busy and busy[0][0] <= start:
            room = heapq.heappop(busy)[1]
        else:
            rooms += 1
            room = rooms
        heapq.heappush(busy, (end, room))
        plan.append((start, end, room))
    return plan


print(assign_rooms([(9, 11), (10, 12), (11, 13), (12, 14)]))
```

Output:
```text
[(9, 11, 1), (10, 12, 2), (11, 13, 1), (12, 14, 2)]
```

### Two sorted lists of intervals

Two people give their free times, both sorted and without overlaps. When are both free? Use one pointer per list. The common part of the two current intervals goes from the later start to the earlier end. Then move the pointer of the interval that ends first, because it cannot overlap with anything further.

### Sort by start or by end

| Task | Sort by |
|---|---|
| merge, insert, find gaps | start |
| most intervals at the same time | events, or start with a heap of ends |
| choose as many as possible without overlap | end, as the lesson on greedy choices shows |
| fewest points that touch all intervals | end |

### The usual mistakes

- Sorting by start and then assuming that the ends are sorted too.
- No clear decision for intervals that only touch.
- Forgetting an interval that lies completely inside another.

### Exercise

Write `common_free(a, b)` for the problem with two people. `common_free([(9, 12), (14, 17)], [(10, 11), (11, 15)])` returns `[(10, 11), (11, 12), (14, 15)]`. Parts of length zero do not count.

### Solution

```python
def common_free(a, b):
    i = j = 0
    common = []
    while i < len(a) and j < len(b):
        start = max(a[i][0], b[j][0])
        end = min(a[i][1], b[j][1])
        if start < end:
            common.append((start, end))
        if a[i][1] < b[j][1]:
            i += 1
        else:
            j += 1
    return common


print(common_free([(9, 12), (14, 17)], [(10, 11), (11, 15)]))
```

Output:
```text
[(10, 11), (11, 12), (14, 15)]
```

Each step moves one pointer, so the cost is O(len(a) + len(b)). When the later start is not before the earlier end, the two intervals do not overlap, and nothing is added.

### Key points

- Sort first. After sorting by start, only the last merged block matters.
- Decide whether touching intervals overlap, and say it aloud.
- Use `max` for the end when you merge, because one interval can lie inside another.
- Turn intervals into start and end events to count how many are active.
- For two sorted lists, move the pointer of the interval that ends first.

### Questions

Question: Why is it enough to compare a new interval with the last merged block?
Answer: The list is sorted by start, so all earlier blocks end before the last block starts. The new interval starts at the same point as the last block or later, so it cannot reach any of them.

Question: How do you find the least number of meeting rooms?
Answer: It is the largest number of meetings that run at the same moment. Sort all starts and ends as events, add one at a start, subtract one at an end, and take the maximum of the running count. If a room is free again at the end time, handle ends before starts at equal times.

Question: When do you prefer the heap of end times to the event count?
Answer: When you need to know which room each meeting gets, or when other data belongs to each room. The heap always gives the room that is free first. Both cost O(n log n).

Question: What bug appears if you write `last_end = end` instead of `max(last_end, end)` in the merge?
Answer: An interval that lies inside the last block would shorten it. For (1, 10) and (2, 3), the block would end at 3, and a later interval (5, 6) would wrongly start a new block.

## Monotonic stacks and queues
For each day, how many days must you wait for a warmer one? For each bar in a chart, how far can it extend before it hits a lower one? These questions ask for the **next greater** or **next smaller** item. Looking ahead from each position costs O(n²). A stack solves all positions in one pass.

### The idea

Walk from left to right and keep a stack of positions that still wait for their answer. When a warmer day arrives, it is the answer for all colder days that wait on top of the stack. Remove them and record the answer. Then the new day waits itself.

The values on the stack always go down from bottom to top. Otherwise, a warmer day on top would already have removed the colder one below it. A stack whose values are always in order is called a **monotonic stack**.

```python
def days_until_warmer(temperatures):
    wait = [0] * len(temperatures)
    stack = []
    for day, warm in enumerate(temperatures):
        while stack and temperatures[stack[-1]] < warm:
            earlier = stack.pop()
            wait[earlier] = day - earlier
        stack.append(day)
        print(warm, "stack", [temperatures[d] for d in stack])
    return wait


print(days_until_warmer([21, 19, 18, 20, 23, 22]))
```

Output:
```text
21 stack [21]
19 stack [21, 19]
18 stack [21, 19, 18]
20 stack [21, 20]
23 stack [23]
22 stack [23, 22]
[4, 2, 1, 1, 0, 0]
```

Every position is pushed once and removed at most once, so the total is O(n), although there is a loop in a loop. Positions that remain on the stack have no warmer day, and their answer stays 0. Store positions, not values, because you usually need distances.

| You look for | Stack from bottom to top | Pop while the top is |
|---|---|---|
| next greater item | falling | smaller than the new item |
| next smaller item | rising | larger than the new item |

At the moment of the push, the item below the new one is the **previous** greater (or smaller) item, so one pass gives you both sides. Decide what happens with equal values, because `<` and `<=` treat them differently.

### The largest rectangle in a chart

Given the heights of bars of width 1, find the largest rectangle that fits. A best rectangle always has the full height of some bar, its lowest one. So for each bar, find how far it can extend: up to the previous smaller bar and the next smaller bar. A rising stack knows both. When a bar is popped, the new bar is its next smaller one, and the bar below it on the stack is its previous smaller one.

```python
def largest_rectangle(heights):
    stack = []
    best = 0
    for right, height in enumerate([*heights, 0]):
        while stack and heights[stack[-1]] >= height:
            top = heights[stack.pop()]
            left = stack[-1] if stack else -1
            best = max(best, top * (right - left - 1))
        stack.append(right)
    return best


print(largest_rectangle([2, 1, 5, 6, 2, 3]), largest_rectangle([3, 3]))
```

Output:
```text
10 6
```

The extra 0 at the end is lower than every bar, so it empties the stack, and no code is needed after the loop. Such a helper value is called a **sentinel**. The width is `right - left - 1`, because both borders are outside. The most frequent bug is to use the position of the popped bar as the left border. The bar may extend further left, over higher bars that were popped before.

The largest rectangle of ones in a grid uses the same function: for each row, count how many ones stand above each column, and treat these counts as a chart.

### Build the smallest result

A stack also helps when you build a sequence and may drop earlier items. Remove k digits from a number so that the rest is as small as possible. A larger digit before a smaller one is always worth removing, and the earlier the better.

```python
def remove_digits(number, k):
    stack = []
    for digit in number:
        while k and stack and stack[-1] > digit:
            stack.pop()
            k -= 1
        stack.append(digit)
    kept = stack[: len(stack) - k]
    return "".join(kept).lstrip("0") or "0"


print(remove_digits("1432219", 3), remove_digits("10200", 1))
print(remove_digits("12", 2))
```

Output:
```text
1219 200
0
```

If the digits only rise, nothing is popped, and the last k digits are cut off at the end.

### The maximum of every window

For each window of k items, report its maximum. A heap needs O(n log n). A **monotonic queue** needs O(n). Keep positions whose values go down. A new item removes all smaller items from the back: they are older and smaller, so they can never be the maximum again. The front is the maximum. Remove it when it leaves the window.

```python
from collections import deque


def window_maximums(values, k):
    queue, result = deque(), []
    for right, value in enumerate(values):
        while queue and values[queue[-1]] <= value:
            queue.pop()
        queue.append(right)
        if queue[0] == right - k:
            queue.popleft()
        if right >= k - 1:
            result.append(values[queue[0]])
    return result


print(window_maximums([4, 2, 12, 3, 8, 7, 1], 3))
```

Output:
```text
[12, 12, 12, 8, 8]
```

It is a queue and not a stack because items leave at both ends: weak ones at the back, old ones at the front.

### Exercise

A stock has a price each day. The span of a day is the number of days in a row, ending today, with a price that is not higher than today's price. Write `spans(prices)`. `spans([100, 80, 60, 70, 60, 75, 85])` returns `[1, 1, 1, 2, 1, 4, 6]`.

### Solution

```python
def spans(prices):
    result, stack = [], []
    for day, price in enumerate(prices):
        while stack and prices[stack[-1]] <= price:
            stack.pop()
        result.append(day - (stack[-1] if stack else -1))
        stack.append(day)
    return result


print(spans([100, 80, 60, 70, 60, 75, 85]))
```

Output:
```text
[1, 1, 1, 2, 1, 4, 6]
```

The span reaches back to the previous greater price. After the pops, that day is on top of the stack. If the stack is empty, the span covers all days from the beginning, and -1 gives the right count.

### Key points

- A monotonic stack holds positions that still wait for their next greater or smaller item.
- Each position is pushed and popped at most once, so the pass is O(n).
- For the largest rectangle, the borders are the previous and the next smaller bar.
- A sentinel at the end empties the stack without extra code.
- For window maximums, use a deque: smaller items leave at the back, old items at the front.

### Questions

Question: Why is a monotonic stack linear although it has a while loop inside a for loop?
Answer: Every position enters the stack exactly once and leaves it at most once. So the inner loop runs at most n times in total over the whole pass, not n times per item.

Question: How do you recognize a problem for a monotonic stack?
Answer: It asks, for each item, about the nearest item to the left or right that is larger or smaller, or it depends on how far an item can extend until a smaller or larger one stops it. Examples are waiting days, spans, charts and buildings with a view.

Question: Why is a heap not the best choice for the maximum of every window?
Answer: A heap needs O(log n) per step and keeps old items that must be skipped later. The monotonic queue drops items as soon as a newer and larger one arrives, so each step is O(1) amortized.

Question: In the rectangle problem, why is the left border the item below on the stack and not the popped position?
Answer: Bars between the item below and the popped bar were higher and were popped earlier, so the popped bar can extend over them. The first bar that stops it on the left is the smaller one that is still on the stack.
