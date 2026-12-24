---
title: Range queries and special structures
level: advanced
---

## Sparse tables for data that never changes
You have a long list of measurements, and users ask for the lowest value between any two positions. Prefix sums do not help, because a minimum cannot be undone. Storing the answer for every possible range would need O(n²) memory. A **sparse table** stores the answers for a few chosen ranges and answers every query in O(1).

### The idea

Store the minimum only for ranges whose length is a **power of two**: 1, 2, 4, 8 and so on. For each start there are about log n such lengths, so the table has O(n log n) entries.

Any other range can be **covered by two** of these, one from its start and one that ends at its end. They may overlap. For a minimum this does no harm, because counting a value twice does not change the minimum.

```text
values   7  2  5  9  1  6  3
index    0  1  2  3  4  5  6

minimum from 1 to 5 (length 5), largest power of two that fits: 4

         [2  5  9  1]             start 1, length 4 -> 1
            [5  9  1  6]          start 2, length 4 -> 1
                                  answer: min(1, 1) = 1
```

### Building the table

A range of length 8 is two ranges of length 4 side by side. So each row follows from the row before.

```python
class SparseTable:
    def __init__(self, values):
        self.rows = [list(values)]
        length = 1
        while 2 * length <= len(values):
            before = self.rows[-1]
            self.rows.append([
                min(before[i], before[i + length])
                for i in range(len(values) - 2 * length + 1)
            ])
            length *= 2

    def minimum(self, first, last):
        """Smallest value from first to last, both included."""
        row = (last - first + 1).bit_length() - 1
        length = 1 << row
        return min(self.rows[row][first], self.rows[row][last - length + 1])


table = SparseTable([7, 2, 5, 9, 1, 6, 3])
for row in table.rows:
    print(row)
print(table.minimum(1, 5), table.minimum(0, 3), table.minimum(5, 5))
```

Output:
```text
[7, 2, 5, 9, 1, 6, 3]
[2, 2, 5, 1, 1, 3]
[2, 1, 1, 1]
1 2 6
```

`bit_length() - 1` gives the exponent of the largest power of two that fits. For a length of 5, which is 101 in binary, the bit length is 3, so the row is 2 and the length 4. Every query looks at two entries. There is no loop.

### For which operations does it work?

The overlap is only allowed if combining a value with itself changes nothing. Such an operation is called **idempotent**.

| Operation | Overlap allowed? | O(1) query |
|---|---|---|
| minimum, maximum | yes | yes |
| greatest common divisor | yes | yes |
| bitwise and, or | yes | yes |
| sum, product | no | no, but O(log n) with ranges side by side |
| exclusive or | no | no, but prefix values work |

For sums, use prefix sums. They are simpler and need less memory.

### The limit: no changes

If one value changes, every range that contains it is wrong. A long range contains many positions, so an update costs O(n) in total. A sparse table is therefore only for data that stays fixed. For data that changes, the next two lessons have better answers.

| Structure | Build | Query | Change one value | Memory |
|---|---|---|---|---|
| look at each item | none | O(n) | O(1) | O(1) |
| sparse table | O(n log n) | O(1) | O(n) | O(n log n) |
| segment tree | O(n) | O(log n) | O(log n) | O(n) |

When you expect millions of queries on fixed data, the sparse table wins. For a few hundred, the plain loop or a segment tree is enough.

### The same trick for walking up a tree

The idea of storing jumps with lengths that are powers of two has a second famous use. In a tree with many nodes, somebody asks: who is the ancestor 13 levels above this node? Walking up takes 13 steps, and in a deep tree it can take n.

Store for each node its ancestor 1, 2, 4, 8, ... levels above. Then 13 = 8 + 4 + 1 takes three jumps. This method is called **binary lifting**. It answers such questions in O(log n), and it is a standard way to find the lowest common ancestor for many queries on a fixed tree: bring both nodes to the same depth, then jump up together as long as the ancestors differ.

```python
def build_jumps(parents):
    """parents[i] is the parent of node i; the root is its own parent."""
    jumps = [parents]
    while (1 << len(jumps)) < len(parents):
        last = jumps[-1]
        jumps.append([last[last[node]] for node in range(len(parents))])
    return jumps


def ancestor(jumps, node, levels):
    for power, row in enumerate(jumps):
        if levels >> power & 1:
            node = row[node]
    return node


chain = [0, 0, 1, 2, 3, 4, 5, 6, 7, 8]
jumps = build_jumps(chain)
print(ancestor(jumps, 9, 5), ancestor(jumps, 9, 8), ancestor(jumps, 4, 0))
```

Output:
```text
4 1 4
```

The two steps "jump 4, then jump 4 again" give a jump of 8, just as two short ranges gave a longer one. The function expects that `levels` is not larger than the depth of the node.

### Exercise

`rows` of a sparse table for 1,000,000 values: how many rows are there, and about how many entries in total? How much memory does it take with 4 bytes per entry?

### Solution

The rows have the lengths 1, 2, 4, up to the largest power of two that is not greater than 1,000,000. That is 2^19 = 524,288. So there are 20 rows. The first has 1,000,000 entries, and the last has 1,000,000 - 524,288 + 1, so about 476,000. The sum is 20 × 1,000,000 minus (0 + 1 + 3 + 7 + ... + 524,287), which is about 19 million entries, or 76 megabytes. The original data needs 4 megabytes. This shows the price of the O(1) query: about 19 times the memory.

### Key points

- A sparse table stores the answers for all ranges whose length is a power of two.
- Two overlapping ranges cover any query, so a minimum query is O(1).
- It works for idempotent operations such as min, max and gcd, but not for sums.
- It fits only fixed data, and it needs O(n log n) memory.

### Questions

Question: Why can a sparse table answer range minimum queries in O(1), but not range sum queries?
Answer: The query is covered by two stored ranges that may overlap. A value that is counted twice does not change a minimum, but it does change a sum. For sums on fixed data, prefix sums give O(1) queries with less memory.

Question: Why is a sparse table a bad choice if the data changes?
Answer: One value is part of many stored ranges, up to half of the entries in the long rows. A single change would cost O(n) updates in total. A segment tree changes one value in O(log n).

Question: How would you answer many queries for the k-th ancestor in a large fixed tree?
Answer: With binary lifting. I store for each node the ancestor 1, 2, 4, 8 and more levels up, which takes O(n log n) memory. A query splits k into powers of two and makes at most log n jumps.

## Fenwick trees for changing sums
A shop wants the total of any range of days, and the numbers also change, because corrections arrive. With a plain array, a change is O(1) and a sum is O(n). With prefix sums, the sum is O(1) and a change is O(n). If both are frequent, both are slow.

A **Fenwick tree**, also called a **binary indexed tree**, does both in O(log n). It needs one array and about ten lines of code.

### Which position covers what

The positions count from 1. Each position stores the sum of a small block that **ends** at that position. The length of the block is the lowest bit that is set in the position.

```text
position   binary   lowest bit   covers the values
1          0001     1            1
2          0010     2            1-2
3          0011     1            3
4          0100     4            1-4
5          0101     1            5
6          0110     2            5-6
7          0111     1            7
8          1000     8            1-8
```

To get the sum of the first 7 values, take the block that ends at 7, then the one that ends where this block began, and so on.

```text
7 = 0111   block 7       remove the lowest bit -> 6
6 = 0110   block 5-6     remove the lowest bit -> 4
4 = 0100   block 1-4     remove the lowest bit -> 0, done
```

A number has at most log2(n) + 1 bits, so there are at most that many steps.

To change value 5, you must update every block that contains it: 5, then 6, then 8. Here you **add** the lowest bit each time: 5 + 1 = 6, 6 + 2 = 8.

The lowest bit of i is `i & -i`. In binary, -i has the same lowest bit as i and all higher bits turned around. So only that bit survives the "and".

### The code

```python
class Fenwick:
    def __init__(self, values):
        self.tree = [0, *values]
        for i in range(1, len(self.tree)):
            above = i + (i & -i)
            if above < len(self.tree):
                self.tree[above] += self.tree[i]

    def add(self, index, amount):
        """Add to the value at index, counted from 0."""
        i = index + 1
        while i < len(self.tree):
            self.tree[i] += amount
            i += i & -i

    def prefix(self, count):
        """Sum of the first count values."""
        total = 0
        while count > 0:
            total += self.tree[count]
            count -= count & -count
        return total

    def between(self, first, last):
        return self.prefix(last + 1) - self.prefix(first)


sales = Fenwick([3, 2, 5, 1, 4, 6, 2])
print(sales.prefix(7), sales.between(2, 4))
sales.add(3, 10)
print(sales.between(2, 4), sales.between(0, 0))
print(sales.tree)
```

Output:
```text
23 10
20 3
[0, 3, 5, 5, 21, 4, 10, 2]
```

The constructor passes each finished block on to the next larger one that contains it. That is O(n). Calling `add` n times also works, in O(n log n).

`add` takes a **difference**, not a new value. To set a value, you need the old one: add `new - old`. Keep the original values in a second array if you need this.

> Position 0 has no lowest bit, so a loop that starts there never moves. This is why the tree counts from 1. Mixing the two ways of counting is the most common bug.

### What else it can do

**Counting inversions.** An inversion is a pair in the wrong order: a larger value stands before a smaller one. The number of inversions tells how unsorted a list is. Go through the values and use the tree as a table of counts: for each value, ask how many larger ones came before.

```python
def count_inversions(values):
    rank = {v: i for i, v in enumerate(sorted(set(values)), start=1)}
    tree = [0] * (len(rank) + 1)
    inversions = 0
    for seen, value in enumerate(values):
        i = rank[value]
        not_larger = 0
        while i > 0:
            not_larger += tree[i]
            i -= i & -i
        inversions += seen - not_larger
        i = rank[value]
        while i < len(tree):
            tree[i] += 1
            i += i & -i
    return inversions


print(count_inversions([3, 1, 2, 5, 4]), count_inversions([1000000, -7, 5]))
```

Output:
```text
3 2
```

The dictionary `rank` replaces the values by the numbers 1, 2, 3 and so on. This step is called **coordinate compression**. Only the order matters here, so huge or negative values need no huge array.

**Adding to a whole range, reading single values.** Store the differences instead of the values, as with the difference array. Adding x to a range is then two calls of `add`, and one value is a prefix sum. Both are O(log n).

**Two dimensions.** The same loops, one inside the other, give sums of rectangles in a changing matrix in O(log rows × log columns).

### Its limits

It needs an operation that can be undone, because `between` subtracts one prefix from another. Sums and exclusive or are fine. For a minimum or maximum of any range, use a segment tree.

### Exercise

Players have scores from 0 to 999. After each game one score is added. Report how many earlier scores were strictly lower. For the scores 500, 200, 700, 500 print `0 0 2 1`.

### Solution

```python
def add(tree, score):
    i = score + 1
    while i < len(tree):
        tree[i] += 1
        i += i & -i


def lower(tree, score):
    count, i = 0, score
    while i > 0:
        count += tree[i]
        i -= i & -i
    return count


tree = [0] * 1001
answers = []
for score in (500, 200, 700, 500):
    answers.append(lower(tree, score))
    add(tree, score)
print(*answers)
```

Output:
```text
0 0 2 1
```

The score s is counted at position s + 1. So the positions 1 to s hold the scores 0 to s - 1, which are exactly the lower ones.

### Key points

- A Fenwick tree changes a value and gives a prefix sum in O(log n), with one array.
- Position i covers a block whose length is the lowest set bit, `i & -i`.
- A sum removes the lowest bit at each step, and an update adds it.
- Count from 1, add differences, and use it only for operations that can be undone.

### Questions

Question: When do you use a Fenwick tree instead of prefix sums?
Answer: When the values change between the queries. Prefix sums answer in O(1), but one change costs O(n), because all later sums must be updated. A Fenwick tree needs O(log n) for both.

Question: What does `i & -i` calculate, and why is it useful here?
Answer: It gives the lowest bit that is set in i. In a Fenwick tree this is the length of the block that ends at i. Subtracting it moves to the block before, for sums, and adding it moves to the next larger block that contains i, for updates.

Question: Can a Fenwick tree give the maximum of any range?
Answer: Not directly. A range is calculated as the difference of two prefixes, and a maximum cannot be subtracted. It can only keep the maximum of a prefix when values never get smaller. For general range maximums I use a segment tree.

Question: How do you count inversions in O(n log n)?
Answer: Replace the values by their ranks and go through the list. For each value, ask a Fenwick tree how many of the values seen so far are not larger, subtract this from the number seen, and add the result. Then record the value in the tree. A merge sort that counts while merging also works.

## Segment trees
A Fenwick tree handles sums. A **segment tree** handles any operation that joins the results of two neighboring ranges: sum, minimum, maximum, greatest common divisor, even "the longest run of ones". Changes and queries cost O(log n). With one more idea it can also change a whole range at once.

### The structure

Each node covers a range. The root covers everything, and each child covers half of its parent's range. The leaves cover one value each. Each node stores the result for its range.

```text
values   5  8  3  7            operation: minimum

                [0-3] 3
               /       \
          [0-1] 5     [2-3] 3
          /    \       /    \
         5      8     3      7
```

- **Change a value**: change the leaf, then calculate every node above it again. That is one node per level.
- **Query a range**: join the results of a few nodes that cover the range exactly. At most two nodes per level are needed.

### The short form without recursion

Store the tree in an array of 2n places. The leaves are at n to 2n - 1, the parent of node i is i // 2, and its children are 2i and 2i + 1. Place 0 is not used.

```python
class SegmentTree:
    def __init__(self, values, join, neutral):
        self.n = len(values)
        self.join, self.neutral = join, neutral
        self.tree = [neutral] * self.n + list(values)
        for i in range(self.n - 1, 0, -1):
            self.tree[i] = join(self.tree[2 * i], self.tree[2 * i + 1])

    def set(self, index, value):
        i = index + self.n
        self.tree[i] = value
        while i > 1:
            i //= 2
            self.tree[i] = self.join(self.tree[2 * i], self.tree[2 * i + 1])

    def query(self, first, last):
        """Join the values from first to last, both included."""
        left_part = right_part = self.neutral
        low, high = first + self.n, last + self.n + 1
        while low < high:
            if low % 2 == 1:
                left_part = self.join(left_part, self.tree[low])
                low += 1
            if high % 2 == 1:
                high -= 1
                right_part = self.join(self.tree[high], right_part)
            low //= 2
            high //= 2
        return self.join(left_part, right_part)


lowest = SegmentTree([5, 8, 3, 7, 9, 4], min, float("inf"))
print(lowest.query(0, 1), lowest.query(3, 5))
lowest.set(5, 10)
print(lowest.query(3, 5), lowest.query(0, 5))

total = SegmentTree([5, 8, 3, 7, 9, 4], lambda a, b: a + b, 0)
print(total.query(1, 4))
```

Output:
```text
5 4
7 3
27
```

How does the query work? `low` and `high` start at the leaves and move up together. If `low` is a **right** child (an odd number), its parent also covers something to the left of the range. So take the node itself, and step to the right. For `high`, which is one past the end, it is the mirror image. After each step, go up to the parents.

The `neutral` value changes nothing when it is joined: 0 for sums, infinity for a minimum, 1 for products. The two parts are kept apart, so the order stays right even for operations where the order matters, such as joining texts.

### Changing a whole range: lazy propagation

"Give everyone from position 2 to 90,000 five points more." Changing each leaf would be O(n). But if a node is completely inside the range, we can calculate its new result at once: a minimum grows by 5, and a sum grows by 5 for each value. We note at this node: **the children still have to get 5**. Only when a later operation needs the children is the note passed down. This is called **lazy propagation**.

```python
class RangeAddMin:
    def __init__(self, values):
        self.n = len(values)
        self.low = [0] * (4 * self.n)
        self.owed = [0] * (4 * self.n)
        self._build(1, 0, self.n - 1, values)

    def _build(self, node, left, right, values):
        if left == right:
            self.low[node] = values[left]
            return
        middle = (left + right) // 2
        self._build(2 * node, left, middle, values)
        self._build(2 * node + 1, middle + 1, right, values)
        self.low[node] = min(self.low[2 * node], self.low[2 * node + 1])

    def _push(self, node):
        for child in (2 * node, 2 * node + 1):
            self.low[child] += self.owed[node]
            self.owed[child] += self.owed[node]
        self.owed[node] = 0

    def visit(self, first, last, amount=0, node=1, left=0, right=None):
        """Add amount to first..last and return the minimum of that range."""
        right = self.n - 1 if right is None else right
        if last < left or right < first:
            return float("inf")
        if first <= left and right <= last:
            self.low[node] += amount
            self.owed[node] += amount
            return self.low[node]
        self._push(node)
        middle = (left + right) // 2
        found = min(
            self.visit(first, last, amount, 2 * node, left, middle),
            self.visit(first, last, amount, 2 * node + 1, middle + 1, right),
        )
        self.low[node] = min(self.low[2 * node], self.low[2 * node + 1])
        return found


points = RangeAddMin([5, 8, 3, 7, 9, 4])
print(points.visit(0, 5))
points.visit(1, 3, amount=5)
print(points.visit(0, 5), points.visit(1, 3), points.visit(2, 2))
```

Output:
```text
3
4 8 8
```

Each visit has three cases: the node is outside the range, completely inside, or partly inside. Only in the third case does it go down, and before that it passes its note on. The same method reads and writes here: a visit with amount 0 is a pure query.

### Costs and choice

| Need | Structure |
|---|---|
| fixed data, sums | prefix sums |
| fixed data, minimum | sparse table |
| changing values, sums | Fenwick tree |
| changing values, any joinable operation | segment tree |
| changes to whole ranges | segment tree with lazy propagation |

Building is O(n), and a query or a change is O(log n). The recursive form often uses 4n places, because the tree is not perfect when n is not a power of two, and its node numbers can have gaps.

### What a node can store

The art is to find **what two halves must know** so that they can be joined. For "the largest sum of neighboring values", one number is not enough, because the best part may cross the middle. Store four: the total sum, the best sum that starts at the left border, the best sum that ends at the right border, and the best anywhere. From these four of both halves you can calculate the four of the whole.

### Exercise

Use the first class to answer: what is the largest sum of neighboring values, for `[2, -5, 4, 3, -1, 6, -9]`? Each leaf holds `(total, best start, best end, best)`. Write `join`. The answer is 12.

### Solution

```python
from functools import reduce


def join(a, b):
    return (
        a[0] + b[0],
        max(a[1], a[0] + b[1]),
        max(b[2], b[0] + a[2]),
        max(a[3], b[3], a[2] + b[1]),
    )


values = [2, -5, 4, 3, -1, 6, -9]
leaves = [(v, v, v, v) for v in values]
print(reduce(join, leaves)[3])
print(reduce(join, leaves[:2])[3])
```

Output:
```text
12
2
```

The best part is 4 + 3 - 1 + 6. The last line in `join` has the case across the middle: the best end of the left half plus the best start of the right half. For testing, `reduce` is enough. In the tree, use this `join` with the neutral value `(0, -inf, -inf, -inf)`, and every range can be asked in O(log n) while values change.

### Key points

- Each node of a segment tree stores the joined result of its range, and a query joins O(log n) nodes.
- It works for every operation that can join two neighboring ranges.
- Lazy propagation notes a change at a node and passes it down only when needed, so range updates are O(log n).
- For plain sums, a Fenwick tree is shorter and uses less memory.

### Questions

Question: What is the difference between a Fenwick tree and a segment tree?
Answer: Both change a value and answer a range query in O(log n). A Fenwick tree is shorter and smaller, but it needs an operation that can be undone, such as a sum. A segment tree works for any joinable operation, including minimum and maximum, and it supports range updates with lazy propagation.

Question: Explain lazy propagation.
Answer: When an update covers the whole range of a node, the result of the node is changed at once, and the node remembers what its children still have to receive. The note is passed down only when a later operation goes below that node. So a range update touches O(log n) nodes instead of all leaves.

Question: How many nodes does a range query join, and why?
Answer: At most about two per level, so O(log n). The range is covered by whole nodes in the middle, and only at its two borders does the search have to go further down.

Question: When would you not use a segment tree, although you have range queries?
Answer: When the data never changes: prefix sums for sums and sparse tables for minimums answer in O(1). Also when there are few queries, since a simple loop over the range is shorter and often fast enough.

## Bloom filters and counting with little memory
A browser wants to warn about dangerous addresses. The list has many millions of entries. Sending the full list to every device is too much, and asking a server for each page is slow. What if a small structure could say: "this address is certainly not on the list" or "perhaps it is"? Only in the second case the program asks the server.

A **Bloom filter** does this. It is a set that never stores the items. It answers "is x in the set?" with **no** (always right) or **perhaps** (sometimes wrong).

### How it works

Take an array of m bits, all 0, and k hash functions. To add an item, calculate its k positions and set these bits to 1. To test an item, look at its k positions. If any bit is 0, the item was never added, because adding it would have set the bit. If all are 1, it was probably added, but the bits may also come from other items.

```text
m = 12, k = 3

add "ana":  positions 1, 5, 9     0 1 0 0 0 1 0 0 0 1 0 0
add "bo":   positions 3, 5, 10    0 1 0 1 0 1 0 0 0 1 1 0

test "cy":  positions 1, 4, 10    bit 4 is 0: certainly not there
test "di":  positions 1, 3, 9     all are 1: perhaps (a false positive)
```

### The code

Python's `hash` is not stable for texts, so the example uses `hashlib`. Two numbers from one digest are enough to build all k positions: `a + i × b`.

```python
import hashlib
import math


class BloomFilter:
    def __init__(self, expected, error_rate):
        bits = -expected * math.log(error_rate) / math.log(2) ** 2
        self.size = math.ceil(bits)
        self.hashes = max(1, round(self.size / expected * math.log(2)))
        self.bits = bytearray(self.size // 8 + 1)

    def _positions(self, item):
        digest = hashlib.sha256(item.encode()).digest()
        first = int.from_bytes(digest[:8], "big")
        step = int.from_bytes(digest[8:16], "big") | 1
        return [(first + i * step) % self.size for i in range(self.hashes)]

    def add(self, item):
        for place in self._positions(item):
            self.bits[place // 8] |= 1 << place % 8

    def __contains__(self, item):
        return all(
            self.bits[place // 8] >> place % 8 & 1
            for place in self._positions(item)
        )


seen = BloomFilter(expected=1000, error_rate=0.01)
for number in range(1000):
    seen.add(f"user{number}")
print(seen.size, seen.hashes, len(seen.bits))
print(all(f"user{number}" in seen for number in range(1000)))
wrong = sum(f"guest{number}" in seen for number in range(10_000))
print(50 < wrong < 150)
```

Output:
```text
9586 7 1199
True
True
```

The program expects about 1 percent wrong answers, so around 100 of 10,000, and the last line checks that the number is close to it.

### Choosing the size

For n items and an error rate p, the best values are m = -n × ln(p) / (ln 2)² bits and k = (m / n) × ln 2 hash functions. You need not learn the formulas, but learn the result: **about 10 bits per item give 1 percent false positives, and each further factor of ten costs about 5 more bits.** The length of the items does not matter.

| Error rate | Bits per item | Hash functions |
|---|---|---|
| 10 percent | 4.8 | 3 |
| 1 percent | 9.6 | 7 |
| 0.1 percent | 14.4 | 10 |

### Limits

- You cannot **delete**. Setting a bit back to 0 could remove other items too, and then the filter would give a wrong "no". A **counting** Bloom filter uses small counters instead of bits, and it needs several times the memory.
- You cannot list the items.
- It does not grow. With more items than planned, more bits are 1, and the error rate rises. A full filter always says "perhaps".

### Where it is used

It makes sense where "no" is the common answer, and where checking for real is expensive.

- LSM databases keep a filter for each file on disk. A lookup skips every file whose filter says no.
- A cache or a database is protected from many requests for keys that do not exist.
- A web crawler asks whether it has seen an address before.

Always ask what a wrong "perhaps" costs. If it is only a needless disk read, all is well. If it means that a real user is refused, follow it with an exact check.

### Relatives that count

Two other structures save memory in the same spirit. Both give estimates.

- A **count-min sketch** estimates how often each item appeared. It has a few rows of counters, with one hash function per row. To count an item, add 1 in every row. To ask, take the **smallest** of its counters, because collisions can only make a counter too large.
- **HyperLogLog** estimates how many **different** items there were. It looks at the hashes as bits. A hash that starts with 20 zeros is rare, so if you saw one, you have probably seen about a million different items. Many small estimates are averaged. A few kilobytes are enough for billions of items, with an error of about 1 to 2 percent.

```python
import hashlib

ROWS, WIDTH = 4, 50
table = [[0] * WIDTH for _ in range(ROWS)]


def places(item):
    for row in range(ROWS):
        digest = hashlib.sha256(f"{row}:{item}".encode()).digest()
        yield row, int.from_bytes(digest[:4], "big") % WIDTH


words = ["tea"] * 40 + ["milk"] * 25 + [f"item{n}" for n in range(30)]
for word in words:
    for row, column in places(word):
        table[row][column] += 1

estimate = min(table[row][column] for row, column in places("tea"))
print(estimate >= 40, estimate <= 43)
```

Output:
```text
True True
```

### Exercise

A service has 50 million known user names and wants to answer "is this name free?" without asking the database in most cases. Calculate the memory of a Bloom filter with 1 percent errors. Then say what the service must do after each of the two answers.

### Solution

50 million × 9.6 bits is 480 million bits, so about 60 megabytes. If the filter says "no", the name is certainly not taken, and no database read is needed for this check. If it says "perhaps", ask the database. For a free name, this happens in about 1 percent of the cases. When the account is created, the database must still enforce that names are unique, because two people can ask for the same name at the same moment. New names must also be added to the filter.

### Key points

- A Bloom filter says "certainly not" or "perhaps", and it never misses an item that was added.
- About 10 bits per item give 1 percent false positives, whatever the size of the items.
- It cannot delete or list items, and it gets worse when it holds more than planned.
- Count-min sketches estimate frequencies, and HyperLogLog estimates the number of different items.

### Questions

Question: Can a Bloom filter give a false negative?
Answer: No. Adding an item sets all its bits, and bits are never set back. If one of its bits is 0, the item was not added. Only false positives are possible, when other items have set all of its bits.

Question: Why can you not remove an item from a normal Bloom filter?
Answer: Its bits may be shared with other items. Setting them back to 0 would make the filter say no for items that are still in the set. A counting filter with small counters allows removal and needs more memory.

Question: Give an example where a Bloom filter saves real work.
Answer: A storage engine that keeps its data in many sorted files on disk. Before it reads a file, it asks the filter of that file in memory. For most files the answer is no, so the read is skipped. A false positive only costs one needless read.

Question: You must estimate the number of different visitors per day with little memory. What do you use?
Answer: HyperLogLog. It needs a few kilobytes for any number of visitors and has an error of about one or two percent. Sketches of several days can be merged. An exact set would need memory for every visitor.

## Persistent structures and ropes
Normal structures forget. After you change a list, the old version is gone. A **persistent** structure keeps every version usable after a change. The word has nothing to do with saving on a disk here. It means that no change destroys what was there.

Copying everything before each change would do it, at O(n) per change. The trick is to copy only what changes and to **share** the rest. This is called **structural sharing**. It is safe because shared parts are never changed.

### A persistent stack

A linked list is persistent almost for free. Pushing creates one node that points at the old list.

```text
a = [3 -> 2 -> 1]
b = push(a, 4)             4 --+
c = push(a, 5)             5 --+--> 3 -> 2 -> 1

a, b and c are three versions, and they share three nodes
```

```python
def push(stack, value):
    return (value, stack)


def values(stack):
    while stack:
        value, stack = stack
        yield value


a = push(push(push(None, 1), 2), 3)
b, c = push(a, 4), push(a, 5)
print(list(a), list(values(b)), list(values(c)))
print(b[1] is c[1])
```

Output:
```text
[3, (2, (1, None))] [4, 3, 2, 1] [5, 3, 2, 1]
True
```

The first item of the output shows the inner form: nested pairs. The last line proves the sharing: both versions hold the same tail.

### Persistent trees: path copying

In a search tree, an insert changes only nodes on the path from the root to the new leaf. So copy these nodes, and let the copies point at the old subtrees beside the path. With a balanced tree, that is O(log n) new nodes per version.

```text
insert 65:   old root 50            new root 50'
             /        \             /         \
           30          70         30 (old)     70'
                      /  \                    /   \
                    60    80                60'    80 (old)
                                               \
                                                65
```

```python
def insert(tree, key):
    if tree is None:
        return (None, key, None)
    left, here, right = tree
    if key < here:
        return (insert(left, key), here, right)
    if key > here:
        return (left, here, insert(right, key))
    return tree


def keys(tree):
    return keys(tree[0]) + [tree[1]] + keys(tree[2]) if tree else []


versions = [None]
for key in (50, 30, 70, 60, 80, 65):
    versions.append(insert(versions[-1], key))
print(keys(versions[3]), keys(versions[6]))
print(versions[6][0] is versions[5][0], versions[6][2] is versions[5][2])
```

Output:
```text
[30, 50, 70] [30, 50, 60, 65, 70, 80]
True False
```

The left subtree is shared between versions 5 and 6. The right one is new, because the path went through it.

### What this is good for

- **Undo and history**: keep the old roots. Going back is one assignment.
- **Snapshots for readers**: a reader works on one version while a writer builds the next one. No lock is needed, because nothing that the reader sees can change.
- **Quick comparison**: if two versions share the same node, everything below is equal. User interface libraries use this to find out what must be drawn again.
- **Functional languages** such as Clojure, Scala and Haskell build their standard collections this way. The vectors of Clojure and Scala use very wide trees with 32 children per node, so the paths are only a few steps long.
- Version control works similarly: a new commit creates new objects only for the changed files and the folders above them.

The price is more allocation and more work for the garbage collector, and reading by index is slower than in a plain array.

### Ropes: very long texts

A text editor holds a book of several megabytes, and you type a letter in the middle. With one flat string, everything after that place must move, for every key you press.

A **rope** stores the text in small pieces at the leaves of a binary tree. Each inner node stores the length of its left side, called the **weight**.

```text
                 [weight 11]
                /           \
         [weight 6]        "is long"
         /        \
    "Hello "    "text "            "Hello text is long"
```

To find character i, compare with the weight. If i is smaller, go left. Otherwise subtract the weight and go right.

- **Join two ropes**: one new node. O(1), without balancing.
- **Split** at a position: walk down and cut one leaf. O(log n) if the tree is balanced.
- **Insert**: split, then join three parts.
- **Delete**: split twice and leave out the middle.

```python
def length(rope):
    return len(rope) if isinstance(rope, str) else rope[1] + length(rope[2])


def join(left, right):
    return (left, length(left), right)


def char_at(rope, index):
    while not isinstance(rope, str):
        left, weight, right = rope
        if index < weight:
            rope = left
        else:
            rope, index = right, index - weight
    return rope[index]


def split(rope, index):
    if isinstance(rope, str):
        return rope[:index], rope[index:]
    left, weight, right = rope
    if index < weight:
        first, rest = split(left, index)
        return first, join(rest, right)
    first, rest = split(right, index - weight)
    return join(left, first), rest


def text(rope):
    return rope if isinstance(rope, str) else text(rope[0]) + text(rope[2])


book = join(join("Hello ", "text "), "is long")
before, after = split(book, 6)
book = join(join(before, "dear "), after)
print(text(book), "|", char_at(book, 6))
```

Output:
```text
Hello dear text is long | d
```

This rope is also persistent: no piece is ever changed, so the old text is still there for undo. A real rope also balances the tree and joins tiny leaves.

Two simpler structures compete with ropes in editors. A **gap buffer** is an array with a hole at the cursor. Typing fills the hole, which is very fast, and moving the cursor far away moves text. A **piece table** never changes the original text. It appends all new text to a second buffer and keeps a list of pieces that says which part comes from where.

### Exercise

Add an undo function to the persistent tree. Start from an empty tree, insert 5, 2 and 9, undo twice, then insert 7. Print the keys after each of the two undos and at the end.

### Solution

```python
def insert(tree, key):
    if tree is None:
        return (None, key, None)
    left, here, right = tree
    if key < here:
        return (insert(left, key), here, right)
    return (left, here, insert(right, key))


def keys(tree):
    return keys(tree[0]) + [tree[1]] + keys(tree[2]) if tree else []


history = [None]
for key in (5, 2, 9):
    history.append(insert(history[-1], key))
for _ in range(2):
    history.pop()
    print(keys(history[-1]))
history.append(insert(history[-1], 7))
print(keys(history[-1]))
```

Output:
```text
[2, 5]
[5]
[5, 7]
```

Undo removes a version from the history, and no tree is changed or repaired. With normal trees, each kind of change would need its own reverse operation.

### Key points

- A persistent structure keeps old versions usable by copying only what changes and sharing the rest.
- In a balanced tree, path copying costs O(log n) new nodes per change.
- It gives cheap undo, snapshots without locks, and quick comparison of versions.
- A rope stores a long text as a tree of pieces, so inserts in the middle do not move the rest.

### Questions

Question: How can a data structure keep all old versions without copying everything?
Answer: By structural sharing. A change creates new nodes only on the path from the root to the changed place, and these point to the old, unchanged parts. Because no node is ever changed, sharing is safe. In a balanced tree this costs O(log n) per version.

Question: Why do persistent structures need no locks for readers?
Answer: A version never changes after it was made. A reader that holds its root sees one consistent state for as long as it wants, while writers create new roots. Only the step that publishes the newest root must be atomic.

Question: When is a rope better than a normal string?
Answer: For very long texts with many inserts and deletes in the middle, since these cost about O(log n) instead of moving everything behind the place. For short texts, or texts that are mostly read, a flat string is smaller, simpler and faster.

Question: How does a rope find the character at position i?
Answer: Each inner node knows the length of its left side. If i is smaller, the search goes left. Otherwise it subtracts this length and goes right, until it reaches a leaf. This costs O(height), compared with O(1) in a flat string.
