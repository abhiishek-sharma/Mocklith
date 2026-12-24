---
title: Randomness, streams and geometry
level: advanced
---

## Random choices and data streams
Random numbers can make an algorithm simpler and faster. Quicksort with a random pivot is one example. There are two kinds of **randomized algorithms**:

- A **Las Vegas** algorithm is always right, and only its time depends on luck. Quicksort and quickselect belong here.
- A **Monte Carlo** algorithm has a fixed time, and its answer is wrong with a small probability. A comparison by hash without a check is one. Repeat it k times with independent random numbers, and the error shrinks exponentially with k.

### A fair shuffle

A shuffle is fair if each of the n! orders has the same probability. Go from the back to the front, and swap each item with a random one at or before its position. This is the **Fisher-Yates** shuffle, and `random.shuffle` does it for you.

A popular wrong version swaps each item with a random position of the **whole** list. For three items it makes 3 * 3 * 3 = 27 equally likely choices, and 27 cannot be divided evenly among 6 orders. This program goes through all possible random choices of both versions and counts the results.

```python
from collections import Counter
from itertools import product


def outcomes(choices):
    results = Counter()
    for picks in product(*choices):
        items = list("abc")
        for i, pick in zip((2, 1, 0), picks):
            items[i], items[pick] = items[pick], items[i]
        results["".join(items)] += 1
    return dict(sorted(results.items()))


print("fair ", outcomes([range(3), range(2), range(1)]))
print("wrong", outcomes([range(3), range(3), range(3)]))
```

Output:
```text
fair  {'abc': 1, 'acb': 1, 'bac': 1, 'bca': 1, 'cab': 1, 'cba': 1}
wrong {'abc': 4, 'acb': 5, 'bac': 5, 'bca': 4, 'cab': 5, 'cba': 4}
```

### Sample from a stream

A stream delivers items one after another, and you do not know how many will come. Keep k of them so that at the end every item was chosen with the same probability. **Reservoir sampling** does it. Keep the first k items. Item number i, for i larger than k, enters with probability k/i, and replaces a random one of the kept items.

```python
import random


def sample(stream, k, rng):
    kept = []
    for number, item in enumerate(stream, 1):
        if number <= k:
            kept.append(item)
        else:
            place = rng.randrange(number)
            if place < k:
                kept[place] = item
    return kept


rng = random.Random(1)
counts = [0] * 5
for _ in range(10_000):
    for item in sample(range(5), 2, rng):
        counts[item] += 1
print(all(3800 < count < 4200 for count in counts), sum(counts))
```

Output:
```text
True 20000
```

Why is it fair? Look at k = 1. Item i is chosen with probability 1/i. It survives the next item with probability i/(i + 1), the one after with (i + 1)/(i + 2), and so on up to (n - 1)/n. The product of all these is 1/n, for every i. In the test, each of 5 items should be kept in about 2/5 of the runs, so about 4000 times.

To pick an item with a probability that is proportional to its **weight**, build prefix sums of the weights, draw a random number below the total, and find its place with binary search. That is O(log n) per draw.

### Majority with constant memory

One value fills more than half of a list. Find it with O(1) memory. The **majority vote** keeps one candidate and a counter. An equal item adds one, and a different item takes one away. At zero, the next item becomes the candidate.

```python
def majority(items):
    candidate, count = None, 0
    for item in items:
        if count == 0:
            candidate = item
        count += 1 if item == candidate else -1
    if sum(item == candidate for item in items) * 2 > len(items):
        return candidate
    return None


print(majority("abacaba"), majority("abc"))
```

Output:
```text
a None
```

Each time the counter goes down, one candidate and one different item cancel each other. The majority value has more copies than all others together, so it cannot be cancelled completely. If a majority may be missing, the second pass is necessary. Without it, the function would return "c" for "abc". The idea extends to all values above n/k: keep k - 1 candidates with counters, and check them in a second pass.

### The median so far

After every new number, report the median. Keep two heaps: a max-heap with the smaller half and a min-heap with the larger half. The median is at the roots.

```python
import heapq


class RunningMedian:
    def __init__(self):
        self.low, self.high = [], []

    def add(self, number):
        heapq.heappush(self.low, -number)
        heapq.heappush(self.high, -heapq.heappop(self.low))
        if len(self.high) > len(self.low):
            heapq.heappush(self.low, -heapq.heappop(self.high))

    def median(self):
        if len(self.low) > len(self.high):
            return -self.low[0]
        return (self.high[0] - self.low[0]) / 2


stream = RunningMedian()
for number in (5, 2, 9, 4):
    stream.add(number)
    print(number, stream.median())
```

Output:
```text
5 5
2 3.5
9 5
4 4.5
```

Each number goes through the lower half into the upper half, so the order between the halves is always right. Then the sizes are balanced. Adding costs O(log n), and reading costs O(1).

### Answers that are nearly right

For very large streams, exact answers need too much memory. A small error is often acceptable.

| Question | Structure | Kind of error |
|---|---|---|
| was this item seen before | Bloom filter | may say yes wrongly, never no wrongly |
| how often did this item occur | count-min sketch | never too low, may be too high |
| how many different items | HyperLogLog | a few percent in both directions |
| typical value over time | moving average that decays | old data fades out |

A **Bloom filter** is a list of bits. Each item sets a few bits, chosen by hash functions. If one of the bits is 0, the item was certainly never added. A **count-min sketch** has several rows of counters. Each row counts the item in one place, and other items can share it, so the smallest of the counters is the best estimate.

### Exercise

You have a function that returns a random number from 1 to 5, each equally likely. Build one that returns 1 to 7, each equally likely. Describe the method, and check it by going through all pairs of results.

### Solution

Draw twice. The pair gives one of 25 equally likely numbers from 0 to 24: `5 * (first - 1) + (second - 1)`. Use only 0 to 20, and take the remainder modulo 7 plus 1. If the number is 21 or more, throw it away and draw again. This is **rejection sampling**.

```python
from collections import Counter

results = Counter()
for first in range(1, 6):
    for second in range(1, 6):
        number = 5 * (first - 1) + second - 1
        results[number % 7 + 1 if number < 21 else "again"] += 1
print(dict(results))
```

Output:
```text
{1: 3, 2: 3, 3: 3, 4: 3, 5: 3, 6: 3, 7: 3, 'again': 4}
```

Each of the seven results comes from exactly 3 pairs. Taking all 25 numbers modulo 7 would favor the results 1 to 4. The number of draws has no upper limit, but on average 25/21 rounds are enough.

### Key points

- Las Vegas: always right, random time. Monte Carlo: fixed time, small error.
- A fair shuffle swaps position i with a random position from 0 to i.
- Reservoir sampling keeps item i with probability k/i and needs no total count.
- Majority vote cancels pairs and needs a second pass to confirm.
- Two heaps give the running median in O(log n) per number.

### Questions

Question: Why is it wrong to swap every item with a random position of the whole list?
Answer: This makes n^n equally likely choices for n! orders, and n^n is not divisible by n! for n of 3 or more. So some orders must be more likely than others. The fair version has n * (n - 1) * ... * 1 choices, exactly one per order.

Question: How do you choose one random line from a file of unknown length in a single pass?
Answer: Replace the kept line by line number i with probability 1/i. At the end each of the n lines was kept with probability 1/n. This is reservoir sampling with size 1, and it needs memory for one line only.

Question: How do you find the median of a stream after each new number?
Answer: Keep the smaller half in a max-heap and the larger half in a min-heap, with sizes that differ by at most one. A new number costs O(log n), and the median is the root of the larger heap or the average of both roots.

Question: A Bloom filter says that a user name is taken. What do you know?
Answer: It may be taken, or the filter may be wrong, because other names can have set the same bits. So check the database. If the filter says that the name is not there, that is certain, and you save the lookup.

## Computational geometry in short
Geometry problems in interviews need only a few tools. Most of them rest on one small formula that needs no angles, no square roots and no division. So with whole number coordinates the results are exact.

### The cross product

For three points o, a and b, the **cross product** of the vectors from o to a and from o to b is

`(a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)`

Its sign tells you how you turn when you go from o to a and then on to b:

- positive: a left turn, against the clock
- negative: a right turn, with the clock
- zero: the three points are on one line

Its absolute value is twice the area of the triangle.

```python
def cross(o, a, b):
    return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])


def area(polygon):
    total = 0
    for (x1, y1), (x2, y2) in zip(polygon, polygon[1:] + polygon[:1]):
        total += x1 * y2 - x2 * y1
    return abs(total) / 2


print(cross((0, 0), (4, 0), (4, 3)), cross((0, 0), (1, 1), (3, 3)))
print(area([(0, 0), (4, 0), (4, 3), (0, 3)]))
```

Output:
```text
12 0
12.0
```

The area formula adds the cross products of neighboring corners. It works for any polygon whose sides do not cross, also with dents. The corners must be in order around the shape.

### Do two segments touch

Segment p to q crosses segment r to s if r and s lie on different sides of the line through p and q, and also p and q lie on different sides of the line through r and s. "Different sides" means cross products with different signs. The special case is a cross product of zero: then a point lies on the line, and you must check whether it lies between the two ends.

```python
def cross(o, a, b):
    return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])


def between(p, q, r):
    return (min(p[0], q[0]) <= r[0] <= max(p[0], q[0])
            and min(p[1], q[1]) <= r[1] <= max(p[1], q[1]))


def touch(p, q, r, s):
    a, b = cross(p, q, r), cross(p, q, s)
    c, d = cross(r, s, p), cross(r, s, q)
    if ((a > 0 > b) or (a < 0 < b)) and ((c > 0 > d) or (c < 0 < d)):
        return True
    return (a == 0 and between(p, q, r)) or (b == 0 and between(p, q, s)) or (
        c == 0 and between(r, s, p)) or (d == 0 and between(r, s, q))


print(touch((0, 0), (4, 4), (0, 4), (4, 0)), touch((0, 0), (1, 1), (2, 2), (3, 3)))
print(touch((0, 0), (4, 0), (2, 0), (2, 3)))
```

Output:
```text
True False
True
```

The second pair lies on one line but does not overlap, and the third only touches. These are the cases that a solution with slopes gets wrong.

### Point in a polygon

Send a ray from the point to the right and count how many sides it crosses. An odd number means inside. To count a corner only once, treat each side as including its lower end and not its upper end.

### Convex hull

The **convex hull** of a set of points is the smallest convex shape that contains all of them, like a rubber band around nails. Sort the points by x. Build the lower border from left to right: while the last two points and the new one do not make a left turn, remove the last one. Build the upper border in the same way from right to left.

```python
def cross(o, a, b):
    return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])


def hull(points):
    points = sorted(set(points))
    if len(points) < 3:
        return points

    def border(ordered):
        kept = []
        for point in ordered:
            while len(kept) >= 2 and cross(kept[-2], kept[-1], point) <= 0:
                kept.pop()
            kept.append(point)
        return kept[:-1]

    return border(points) + border(points[::-1])


print(hull([(0, 0), (2, 1), (4, 0), (3, 3), (1, 2), (0, 4), (2, 0)]))
```

Output:
```text
[(0, 0), (4, 0), (3, 3), (0, 4)]
```

This is a stack that is kept in order, like the monotonic stack. Each point is pushed once and popped at most once per border, so after the sort in O(n log n) the rest is O(n). The test `<= 0` also removes points in the middle of a side, such as (2, 0). Use `< 0` to keep them. The two points that are farthest apart are always corners of the hull.

### The closest pair

All pairs cost O(n²). Divide and conquer does it in O(n log n). Sort by x, split in the middle, and solve both halves. Let d be the smaller result. A closer pair can only cross the middle line inside a strip of width 2d. Go through the points in the strip by rising y. Each point needs to be compared only with the few next ones whose y is less than d away. There are at most 7 of them, because more would not fit without two on the same side being closer than d.

### Work without fractions

- Compare squared distances and not distances.
- Compare slopes dy1/dx1 and dy2/dx2 by multiplying: `dy1 * dx2 == dy2 * dx1`. A vertical line is then no special case.
- As a dictionary key for a direction, divide dx and dy by their gcd and fix the sign.
- If floating point numbers cannot be avoided, compare with a small tolerance: `abs(a - b) < 1e-9`, with a size that fits the values.

### Exercise

Write `most_on_line(points)`, the largest number of different points on one straight line. `most_on_line([(1, 1), (3, 2), (5, 3), (4, 1), (2, 3), (1, 4)])` returns 4. Use exact keys for the directions.

### Solution

```python
from collections import Counter
from math import gcd


def most_on_line(points):
    best = min(len(points), 1)
    for i, (x, y) in enumerate(points):
        directions = Counter()
        for a, b in points[i + 1 :]:
            dx, dy = a - x, b - y
            divisor = gcd(dx, dy)
            dx, dy = dx // divisor, dy // divisor
            if dx < 0 or (dx == 0 and dy < 0):
                dx, dy = -dx, -dy
            directions[dx, dy] += 1
        best = max(best, 1 + max(directions.values(), default=0))
    return best


print(most_on_line([(1, 1), (3, 2), (5, 3), (4, 1), (2, 3), (1, 4)]))
```

Output:
```text
4
```

Fix one point and group all later points by their direction from it. Points with the same direction lie on one line through the fixed point. The time is O(n²) with a small factor for the gcd. A division `dy / dx` as key would fail for vertical lines and could confuse nearly equal slopes.

### Key points

- The sign of the cross product tells left turn, right turn or straight.
- Half the absolute sum of the cross products of neighboring corners is the area of a polygon.
- Two segments cross when each separates the ends of the other. Check points on the line separately.
- Convex hull: sort, then keep only left turns, in O(n log n).
- Stay with whole numbers: squared distances and products instead of divisions.

### Questions

Question: How do you find out whether three points lie on one line without a division?
Answer: Compute the cross product of the two vectors from the first point. It is zero exactly when the points are on one line. With whole number coordinates the result is exact, and vertical lines need no special care.

Question: What is the time complexity of computing a convex hull, and what dominates it?
Answer: O(n log n), and the sort dominates. After it, each point is added once and removed at most once per border, so building the hull is O(n).

Question: Why do slopes as floating point numbers cause trouble as dictionary keys?
Answer: Equal slopes can differ in the last digit after rounding, different slopes can be rounded to the same value, and a vertical line has no slope. A pair of whole numbers divided by their gcd, with a fixed sign, is an exact key.

Question: You need the two points of a set that are farthest apart. How does the hull help?
Answer: Both points must be corners of the convex hull, because from any other point you can move outward and increase the distance. The hull usually has far fewer points, and walking around it with two opposite pointers finds the pair in linear time after the hull is built.
