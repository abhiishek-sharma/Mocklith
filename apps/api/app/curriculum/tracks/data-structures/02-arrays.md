---
title: Arrays
level: basic
---

## Arrays and memory addresses
A computer's memory is one long row of bytes, and each byte has a number, its **address**. An **array** is the simplest structure on top of that: items of equal size, stored side by side, without gaps.

Because of this, the computer never searches for item `i`. It calculates where the item is.

```text
address of item i = start address + i * size of one item

index      0      1      2      3      4
         +------+------+------+------+------+
value    |  70  |  85  |  90  |  62  |  78  |
         +------+------+------+------+------+
address  1000   1004   1008   1012   1016     (4 bytes each)

item 3: 1000 + 3 * 4 = 1012
```

One multiplication and one addition give the place, for item 3 and for item 3,000,000. So reading or writing by position is O(1). This also explains why most languages count from zero: the first item is zero steps away from the start.

### What the other operations cost

The rule "side by side, without gaps" is the invariant. An insert or a delete in the middle must keep it, so items have to move.

```text
insert 99 at index 1

before   70  85  90  62  78  __
move         ->  ->  ->  ->
after    70  99  85  90  62  78
```

| Operation | Cost | Why |
|---|---|---|
| read or write at an index | O(1) | one calculation |
| find a value, not sorted | O(n) | look at each item |
| insert or delete at the end | O(1), if there is room | nothing moves |
| insert or delete at the front | O(n) | everything moves |
| insert or delete in the middle | O(n) | half of the items move on average |

The program below does an insert by hand, so that you can see the moves.

```python
def insert_at(slots, used, index, value):
    """slots has free places at the end; used is the number of real items."""
    moves = 0
    for place in range(used, index, -1):
        slots[place] = slots[place - 1]
        moves += 1
    slots[index] = value
    return moves


slots = [70, 85, 90, 62, 78, None, None]
print(insert_at(slots, 5, 1, 99), slots)
print(insert_at(slots, 6, 6, 50), slots)
```

Output:
```text
4 [70, 99, 85, 90, 62, 78, None]
0 [70, 99, 85, 90, 62, 78, 50]
```

The loop runs from the back. If it ran from the front, it would write over an item before that item had been moved.

### Why neighbors are fast

The processor is much faster than main memory. To hide this, it keeps recently used data in small, fast memories called **caches**. It never fetches a single value. It fetches a block of neighbors, a **cache line**, often 64 bytes. When you read an array in order, one fetch brings the next several items too. When you jump around in memory, nearly every step may need a new fetch.

Big O does not show this. Walking through an array and walking through a linked list are both O(n), but the array is often several times faster, because its items are neighbors. This is one reason why arrays are the first choice, and why other structures are often stored in arrays.

### What a Python list really holds

In C, Java and Go, an array of integers holds the integers themselves. A Python list is an array of **references**. Each place holds the address of an object that is somewhere else.

```text
list      [ ref ][ ref ][ ref ]
             |      |      |
             v      v      v
            70    "ab"    3.5
```

This is why one list can hold values of different types: the references all have the same size. It also costs more memory and one more step per read. When you have millions of numbers, use `array.array` from the standard library, or a NumPy array. Both store plain values side by side.

```python
from array import array

readings = array("i", [70, 85, 90])
readings.append(62)
print(readings[3], readings.itemsize)

try:
    readings.append("hot")
except TypeError as error:
    print("TypeError")
```

Output:
```text
62 4
TypeError
```

`"i"` means signed whole numbers, 4 bytes each on common machines. The array refuses anything else, because each place has room only for such a number.

### Bounds

An index must be from 0 to n - 1. Python and Java check each access and raise an error (`IndexError`, `ArrayIndexOutOfBoundsException`). C does not check. It calculates an address outside the array and reads or writes whatever is there. This **buffer overflow** is a classic source of crashes and security holes. Python also accepts negative indexes: `items[-1]` is the last item. A wrong calculation that gives -1 is therefore not an error in Python. It silently reads the wrong end.

### Exercise

Write `delete_at(slots, used, index)`. It removes the item at `index`, moves the later items one place to the left, puts `None` in the free place and returns the new number of items. Test it by removing index 1 from `[5, 6, 7, 8]`.

### Solution

```python
def delete_at(slots, used, index):
    for place in range(index, used - 1):
        slots[place] = slots[place + 1]
    slots[used - 1] = None
    return used - 1


slots = [5, 6, 7, 8]
print(delete_at(slots, 4, 1), slots)
```

Output:
```text
3 [5, 7, 8, None]
```

This time the loop runs from the front, because each item moves left into a place that is already free. If the order of the items does not matter, there is a faster way: copy the last item into the gap and shorten the array. That is O(1).

### Key points

- Item `i` is at start + i × size, so access by position is O(1).
- Inserting or deleting in the middle or at the front moves items and is O(n).
- Neighbors in memory share cache lines, which makes arrays fast in practice.
- A Python list is an array of references, not of values.

### Questions

Question: Why is access by index constant time in an array?
Answer: All items have the same size and lie side by side, so the address is the start address plus the index times the item size. This is one small calculation, whatever the length of the array.

Question: Walking through an array and through a linked list are both O(n). Why is the array usually much faster?
Answer: The processor loads whole cache lines, so reading one array item brings its neighbors into the cache. The nodes of a linked list can be anywhere in memory, so many steps have to wait for main memory. Big O hides this constant factor.

Question: How can you delete an item from the middle of an array in O(1)?
Answer: Only when the order does not matter: copy the last item into the place of the deleted one and reduce the length by one. If the order must stay, the later items have to move, which is O(n).

Question: What happens when a C program writes to index 10 of an array with 10 items?
Answer: The behavior is undefined. C calculates the address after the last item and writes there without a check, so it may damage other data, crash later, or open a security hole. Languages such as Python and Java raise an error instead.

## Build a dynamic array
A plain array has a fixed length, because the memory right after it may already belong to something else. But most programs do not know in advance how many items will come. A **dynamic array** solves this. It is what stands behind Python's `list`, Java's `ArrayList`, C++'s `std::vector` and JavaScript's `Array` in its usual form.

The idea is to keep more room than you need. The structure remembers two numbers:

- **size**: how many items are really there.
- **capacity**: how many items fit into the current block.

```text
size 3, capacity 4
[ A ][ B ][ C ][   ]

append D: there is room
[ A ][ B ][ C ][ D ]          size 4, capacity 4

append E: full, so take a block of 8, copy, then write
[ A ][ B ][ C ][ D ][ E ][   ][   ][   ]    size 5, capacity 8
```

### The code

The class below uses a list with a fixed length as its raw block, and never calls `append` on it. So all the work is visible.

```python
class DynamicArray:
    def __init__(self):
        self._slots = [None]
        self._size = 0

    def __len__(self):
        return self._size

    def capacity(self):
        return len(self._slots)

    def _check(self, index):
        if not 0 <= index < self._size:
            raise IndexError(f"index {index} with size {self._size}")

    def __getitem__(self, index):
        self._check(index)
        return self._slots[index]

    def __setitem__(self, index, value):
        self._check(index)
        self._slots[index] = value

    def _resize(self, capacity):
        block = [None] * capacity
        for place in range(self._size):
            block[place] = self._slots[place]
        self._slots = block

    def append(self, value):
        if self._size == len(self._slots):
            self._resize(2 * len(self._slots))
        self._slots[self._size] = value
        self._size += 1

    def pop(self):
        self._check(self._size - 1)
        self._size -= 1
        value = self._slots[self._size]
        self._slots[self._size] = None
        if 0 < self._size <= len(self._slots) // 4:
            self._resize(len(self._slots) // 2)
        return value


items = DynamicArray()
sizes = []
for letter in "ABCDEFGHI":
    items.append(letter)
    sizes.append(items.capacity())
print(sizes)
while len(items) > 4:
    items.pop()
print(items[0], items[3], len(items), items.capacity())
```

Output:
```text
[1, 2, 4, 4, 8, 8, 8, 8, 16]
A D 4 8
```

### Details that interviewers look for

- `_check` compares with the **size**, not with the capacity. The free places exist in memory, but they are not items. Reading one must be an error.
- `pop` puts `None` into the free place. Without it, the array keeps a reference to an object that nobody can reach any more, and the object is never freed. This is a small memory leak.
- The array shrinks to half when it is only a quarter full. If it shrank at half, then one append and one pop in turn could copy the whole array each time, as the lesson on amortized cost explained.
- An empty array gives `_check(-1)`, which fails, so popping from an empty array is an error, as it should be.

### Costs

| Operation | Cost |
|---|---|
| read or write at an index | O(1) |
| append, pop at the end | O(1) amortized, O(n) in the worst case |
| insert or delete at index i | O(n - i) |
| find a value | O(n) |
| memory | O(n), up to four times the items here after many deletes |

### How real languages grow

Doubling is not a law. Any factor larger than 1 gives O(1) amortized. A small factor wastes less memory and copies more often. CPython's list grows by about one eighth, Java's `ArrayList` by about half, and common C++ libraries use 2 or 1.5.

If you know the final size, say so, and the copies disappear. In C++ this is `reserve`, and in Java it is an argument of the constructor.

```cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<int> marks;
    marks.reserve(1000);
    const int* before = marks.data();
    for (int i = 0; i < 1000; ++i) marks.push_back(i);
    std::cout << marks.size() << "\n";
    std::cout << (before == marks.data() ? "never moved" : "moved") << "\n";
}
```

Output:
```text
1000
never moved
```

This matters for safety too. When a C++ vector grows, its items move to a new address, so older pointers, references and iterators into it become invalid. Using one afterwards is a well-known bug.

> In Python, `[0] * n` creates a list of the right length at once. Use it when you know the length and want to fill places by index.

### Changing a list while you walk through it

A related trap needs no special class. When you delete an item inside a loop over the same list, the later items move left, and the loop skips one.

```python
marks = [40, 45, 80, 30, 90]
for mark in marks:
    if mark < 50:
        marks.remove(mark)
print(marks)

marks = [40, 45, 80, 30, 90]
marks = [mark for mark in marks if mark >= 50]
print(marks)
```

Output:
```text
[45, 80, 90]
[80, 90]
```

After 40 was removed, 45 moved to index 0, and the loop went on to index 1. The first version is also O(n²), since every `remove` searches and moves. Build a new list instead.

### Exercise

Add a method `insert(index, value)` to `DynamicArray`. It must accept an index from 0 to size, where size means "at the end". Write only the method, and explain why the allowed range is one larger than for reading.

### Solution

```python
def insert(self, index, value):
    if not 0 <= index <= self._size:
        raise IndexError(index)
    if self._size == len(self._slots):
        self._resize(2 * len(self._slots))
    for place in range(self._size, index, -1):
        self._slots[place] = self._slots[place - 1]
    self._slots[index] = value
    self._size += 1
```

An array with n items has n + 1 gaps where a new item can go: before each item and after the last one. The method first makes room and then moves the later items from the back, which costs O(n - index).

### Key points

- A dynamic array keeps a size and a capacity, and it moves to a larger block when they are equal.
- Any growth factor above 1 makes appends O(1) amortized.
- Clear the place of a removed item, and shrink only when the array is far from full.
- Reserve the capacity when you know it, and never change a list while a loop walks over it.

### Questions

Question: What is the difference between the size and the capacity of a dynamic array?
Answer: The size is the number of items that are really stored, and the capacity is how many fit into the current block. Appending is cheap while size is smaller than capacity. When they are equal, the array takes a larger block and copies the items.

Question: Why should a dynamic array not shrink as soon as it is half empty?
Answer: Right after a shrink the array would be full, so the next append grows it again, and the next pop shrinks it again. Each of these copies everything. Shrinking at a quarter leaves free room on both sides, so many operations must happen before the next copy.

Question: You keep a pointer to an element of a C++ vector and then push more elements. What can go wrong?
Answer: The vector may have to grow, and then its elements move to a new block and the old one is freed. The pointer then points at freed memory, and using it is undefined behavior. Reserve enough capacity first, or keep the index instead of a pointer.

Question: Why does removing items inside a for loop over the same Python list skip some items?
Answer: A removal moves the later items one place to the left, but the loop still goes to the next index. So the item that moved into the current place is never looked at. Build a new list with the items you want to keep.

## Two pointers and in-place edits
Many array problems have an easy answer with two loops, or with a second array. The interviewer then asks: can you do it in one pass, without extra memory? Very often the answer is **two pointers**. These are two indexes that move through the same array by a rule, so that each step rules out a part of the work.

There are two forms.

- **Read and write pointers** go in the same direction. One reads every item, and the other marks where the next good item goes.
- **Opposite ends** start at both ends and move toward each other. This works when the array is sorted or symmetrical.

### Read and write in one array

Problem: remove duplicates from a sorted array, in place, and return the number of different values. In a sorted array equal values are neighbors, so it is enough to compare with the last value that you kept.

```text
values   1  1  2  2  2  5
         w                     keep 1, write goes to 1
            r                  1 is equal to the last kept: skip
               r               2 is new: write it at index 1
result   1  2  5  .  .  .      three different values
```

```python
def remove_duplicates(values):
    write = 0
    for value in values:
        if write == 0 or value != values[write - 1]:
            values[write] = value
            write += 1
    return write


numbers = [1, 1, 2, 2, 2, 5]
count = remove_duplicates(numbers)
print(count, numbers[:count])
```

Output:
```text
3 [1, 2, 5]
```

The write pointer is never ahead of the read pointer, so no unread value is lost. The invariant is: everything before `write` is already the correct answer for the part we have read. Time O(n), extra space O(1).

The same frame solves a family of problems: move all zeros to the end, remove a given value, keep each value at most twice. Only the condition changes.

### From both ends

Problem: a sorted array and a target. Find two values that add up to the target.

Trying every pair is O(n²). Now put one pointer at each end and look at the sum. If it is too small, the left value is useless: even together with the largest remaining value it is not enough. So move left up. If the sum is too large, the right value is useless for the same reason. Each step removes one value for good.

```python
def pair_with_sum(values, target):
    left, right = 0, len(values) - 1
    while left < right:
        total = values[left] + values[right]
        print(values[left], "+", values[right], "=", total)
        if total == target:
            return left, right
        if total < target:
            left += 1
        else:
            right -= 1
    return None


print(pair_with_sum([2, 5, 8, 11, 19], 16))
```

Output:
```text
2 + 19 = 21
2 + 11 = 13
5 + 11 = 16
(1, 3)
```

The sentence "each step removes one value that cannot be in any answer" is the proof. Say it aloud in an interview. Without the sorted order the sentence is false, and then a hash table is the right tool.

### Three values

Problem: find all groups of three values that add up to zero, without repeated groups. Sort the array. Fix the first value with a loop, and use two pointers for the other two. Skip equal neighbors, so that no group appears twice.

```python
def three_sum(values):
    values = sorted(values)
    found = []
    for first in range(len(values) - 2):
        if first > 0 and values[first] == values[first - 1]:
            continue
        left, right = first + 1, len(values) - 1
        while left < right:
            total = values[first] + values[left] + values[right]
            if total < 0:
                left += 1
            elif total > 0:
                right -= 1
            else:
                found.append([values[first], values[left], values[right]])
                left += 1
                while left < right and values[left] == values[left - 1]:
                    left += 1
    return found


print(three_sum([-1, 0, 1, 2, -1, -4]))
```

Output:
```text
[[-1, -1, 2], [-1, 0, 1]]
```

The loop runs n times and the pointers walk n steps for each, so the time is O(n²). Sorting is only O(n log n) and does not change that.

### Partition into three groups

Problem: an array holds only 0, 1 and 2. Sort it in one pass. Keep three borders: zeros go before `low`, twos go after `high`, and `now` reads the unknown part in between.

```python
def sort_three(values):
    low, now, high = 0, 0, len(values) - 1
    while now <= high:
        if values[now] == 0:
            values[low], values[now] = values[now], values[low]
            low += 1
            now += 1
        elif values[now] == 2:
            values[high], values[now] = values[now], values[high]
            high -= 1
        else:
            now += 1
    return values


print(sort_three([2, 0, 2, 1, 1, 0]))
```

Output:
```text
[0, 0, 1, 1, 2, 2]
```

One detail decides whether the code is right: after a swap with `high`, `now` does not move. The value that came from the back has not been looked at yet. After a swap with `low` it can move, because the value from there is a 1 that was already read, or the same item.

### Exercise

Rotate an array to the right by k places, in place, with O(1) extra space. `[1, 2, 3, 4, 5]` with k = 2 becomes `[4, 5, 1, 2, 3]`. Hint: reverse the whole array, and look at what is still wrong.

### Solution

```python
def reverse_part(values, left, right):
    while left < right:
        values[left], values[right] = values[right], values[left]
        left += 1
        right -= 1


def rotate(values, k):
    if not values:
        return values
    k %= len(values)
    reverse_part(values, 0, len(values) - 1)
    reverse_part(values, 0, k - 1)
    reverse_part(values, k, len(values) - 1)
    return values


print(rotate([1, 2, 3, 4, 5], 2))
print(rotate([1, 2], 5))
```

Output:
```text
[4, 5, 1, 2, 3]
[2, 1]
```

Reversing the whole array brings the right groups to the right places, but each group is backwards. Two more reversals repair that. `k %= len(values)` handles a k that is larger than the array.

### Key points

- A read and a write pointer filter an array in place in one pass.
- Pointers from both ends work on sorted data, because each step rules out one value for good.
- After a swap with an unread part, look at the new value before you move on.
- State the invariant of your pointers aloud, since it is the proof.

### Questions

Question: Why does the two-pointer method for a pair with a given sum need a sorted array?
Answer: It moves a pointer because the order shows that a value cannot be in any answer. If the sum is too small, the left value fails even with the largest remaining value. Without the order this conclusion is wrong, so I would use a hash set of seen values instead.

Question: Two Sum on an unsorted array: sort and use two pointers, or use a hash map?
Answer: The hash map gives O(n) time on average with O(n) memory, and it keeps the original indexes. Sorting takes O(n log n) time and loses the indexes unless you sort pairs, but it needs less extra memory. I would choose by whether memory or time matters more.

Question: In the 0, 1, 2 partition, why does the reading pointer stay after a swap with the right end?
Answer: The value that comes from the right end has not been read yet. It could be a 0 or a 2 and must be placed too. Moving on would leave it in the wrong group.

Question: How do you find all unique triples that add up to zero, and what does it cost?
Answer: Sort the array, fix the first value with a loop, and find the other two with pointers from both ends. Skip equal neighbors so that no triple repeats. The time is O(n²), and the extra space is that of the sort, apart from the result.

## Prefix sums and difference arrays
A shop has the sales of each day in an array. A report asks for the total between two days, and it asks this thousands of times for different days. Adding up the range each time is O(n) per question. The values do not change, so we can prepare.

A **prefix sum** array stores, at place `i`, the sum of the first `i` values. The sum of any range is then one subtraction.

```text
sales          3   1   4   1   5
index          0   1   2   3   4

prefix     0   3   4   8   9  14
index      0   1   2   3   4   5

sum of sales[1..3] = prefix[4] - prefix[1] = 9 - 3 = 6
```

The prefix array has one place more than the values, and it starts with 0, the sum of nothing. With this extra place there is no special case for ranges that start at index 0. Many bugs come from leaving it out.

```python
from itertools import accumulate

sales = [3, 1, 4, 1, 5]
prefix = [0, *accumulate(sales)]


def total(first, last):
    """Sum of sales from first to last, both included."""
    return prefix[last + 1] - prefix[first]


print(prefix)
print(total(1, 3), total(0, 4), total(2, 2))
```

Output:
```text
[0, 3, 4, 8, 9, 14]
6 14 4
```

Preparing costs O(n) once. Each question is O(1). The method works for every operation that can be undone, such as addition and exclusive or. It does not work for the maximum: from the maximum of the first five items you cannot remove the first two.

### Subarrays with a given sum

Problem: how many ranges of neighboring values have the sum k? The values can be negative.

Write the condition with prefix sums. A range from i to j has the sum `prefix[j + 1] - prefix[i]`, and this must be k. So for each end you need the number of earlier prefix sums that are equal to `current - k`. Keep the counts in a dictionary while you walk.

```python
def count_ranges(values, k):
    seen = {0: 1}
    current = found = 0
    for value in values:
        current += value
        found += seen.get(current - k, 0)
        seen[current] = seen.get(current, 0) + 1
    return found


print(count_ranges([1, 1, 1], 2))
print(count_ranges([3, 4, -7, 1, 3, 3, 1, -4], 7))
```

Output:
```text
2
4
```

`seen` starts with `{0: 1}`, because the empty beginning has the sum 0. Without it, ranges that start at index 0 are missed. One pass gives O(n) time and O(n) space. Remember this combination of a prefix sum and a hash map. It also solves "longest range with as many zeros as ones" (count a zero as -1) and "is there a range whose sum can be divided by k" (store the remainder).

### Products and other prefixes

Problem: for each place, the product of all other values, without division. The answer at `i` is the product of everything on the left times the product of everything on the right. One pass from each side is enough.

```python
def products_without_self(values):
    result = [1] * len(values)
    left = 1
    for i in range(len(values)):
        result[i] = left
        left *= values[i]
    right = 1
    for i in range(len(values) - 1, -1, -1):
        result[i] *= right
        right *= values[i]
    return result


print(products_without_self([2, 3, 4, 5]))
```

Output:
```text
[60, 40, 30, 24]
```

### Difference arrays: the reverse trick

Now the other way round. You have many **updates** to ranges, and only at the end you want to see the values. For example: "from day 2 to day 5, three more guests". Changing each day is O(n) per update.

A **difference array** stores only the changes. To add x to the range from first to last, add x at `first` and take x away at `last + 1`. At the end, one running sum gives the real values.

```python
from itertools import accumulate


def guests_per_day(days, bookings):
    change = [0] * (days + 1)
    for first, last, people in bookings:
        change[first] += people
        change[last + 1] -= people
    return list(accumulate(change))[:days]


print(guests_per_day(7, [(1, 3, 2), (2, 5, 4), (5, 6, 1)]))
```

Output:
```text
[0, 2, 6, 6, 4, 5, 1]
```

Each update costs O(1), and the final pass O(n). The same idea answers "how many meetings run at the same time": +1 at each start and -1 at each end.

| You have | Use | Update | Question |
|---|---|---|---|
| fixed values, many range sums | prefix sums | O(n) | O(1) |
| many range updates, read once at the end | difference array | O(1) | O(n) once |
| both, mixed in any order | Fenwick or segment tree | O(log n) | O(log n) |

The last row is a topic of the advanced part of this course.

> In languages with fixed-size integers, prefix sums of large values can overflow. Use a 64-bit type for the sums in Java, C++ and Go.

### Exercise

A sensor writes +1 for "warmer than before" and -1 for "colder". Return the length of the longest range in which both appear equally often. `[1, 1, -1, -1, -1, 1, 1]` gives 6.

### Solution

```python
def longest_even_range(changes):
    first_seen = {0: 0}
    current = best = 0
    for place, change in enumerate(changes, start=1):
        current += change
        if current in first_seen:
            best = max(best, place - first_seen[current])
        else:
            first_seen[current] = place
    return best


print(longest_even_range([1, 1, -1, -1, -1, 1, 1]))
```

Output:
```text
6
```

Both appear equally often when the sum of the range is 0, so when two prefix sums are equal. We store only the first place of each prefix sum, because the earliest start gives the longest range.

### Key points

- Prefix sums answer any range sum in O(1) after O(n) preparation, if the values do not change.
- Keep one extra place with 0 at the start.
- A prefix sum with a hash map counts ranges with a given sum in O(n), also with negative values.
- A difference array makes range updates O(1) when you read the values only at the end.

### Questions

Question: How do you answer many range-sum queries on an array that does not change?
Answer: Build a prefix sum array with one extra 0 at the front, which takes O(n). The sum from i to j is prefix[j + 1] - prefix[i], so each query is O(1). If single values change between queries, a Fenwick tree is better, since one change would force a rebuild of the prefix sums.

Question: Count the subarrays with sum k. Why does a sliding window fail when values can be negative?
Answer: A window works when making it longer never lowers the sum, so that you know which side to move. With negative values the sum can go up or down either way. Use prefix sums and a hash map that counts how often each earlier sum appeared.

Question: Why does the hash map for the subarray-sum problem start with {0: 1}?
Answer: It stands for the empty prefix before the first item. A range that starts at index 0 and has sum k needs an earlier prefix sum of 0. Without that entry, all such ranges are missed.

Question: Can you use the prefix trick for range maximum queries?
Answer: No. It works because a sum can be undone by subtraction, and a maximum cannot be undone. For fixed data I would use a sparse table, and for changing data a segment tree.

## Sorted arrays and binary search
Sorting an array is an investment. It costs O(n log n) once, and after that you find a value in O(log n). For a million items that is about 20 comparisons instead of up to a million.

**Binary search** keeps a range in which the value must be, if it is present at all. It looks at the middle and throws away the half that cannot hold the value.

```text
find 23 in   4   8  15  16  23  42  50
             lo          mid         hi      16 < 23: go right
                             lo  mid hi      42 > 23: go left
                             lo              23 found
                             hi
```

### The version to remember

The most useful form does not ask "where is x?". It asks "what is the first place whose value is not smaller than x?". This place is called the **lower bound**. It always exists, it handles duplicates, and it is also the place where x should be inserted.

```python
def lower_bound(values, wanted):
    low, high = 0, len(values)
    while low < high:
        middle = (low + high) // 2
        if values[middle] < wanted:
            low = middle + 1
        else:
            high = middle
    return low


values = [4, 8, 15, 15, 15, 42]
print(lower_bound(values, 15), lower_bound(values, 16))
print(lower_bound(values, 1), lower_bound(values, 99))
```

Output:
```text
2 5
0 6
```

Check three things each time you write it.

- **The invariant.** Everything before `low` is too small. Everything from `high` on is large enough. When they meet, that is the border.
- **The range.** `high` starts at `len(values)`, not at the last index, because the answer can be "after the end".
- **Progress.** `middle` is always smaller than `high`, so `high = middle` makes the range smaller, and `low = middle + 1` does too. If you write `low = middle`, the loop can run forever when two items are left.

> In languages with fixed-size integers, `(low + high) / 2` can overflow for huge arrays. Write `low + (high - low) / 2` there. Python integers have no such limit.

### The bisect module

Python has this ready. `bisect_left` is the lower bound, and `bisect_right` gives the place after the last equal value. Together they count and slice ranges.

```python
from bisect import bisect_left, bisect_right, insort

prices = [5, 9, 12, 12, 17, 20, 31]
print(bisect_right(prices, 12) - bisect_left(prices, 12))
print(prices[bisect_left(prices, 10):bisect_right(prices, 20)])

insort(prices, 15)
print(prices)

place = bisect_left(prices, 16)
print(place < len(prices) and prices[place] == 16)
```

Output:
```text
2
[12, 12, 17, 20]
[5, 9, 12, 12, 15, 17, 20, 31]
False
```

`insort` finds the place in O(log n), but the insert itself moves items, so it is O(n) in total. That is the weak side of a sorted array. The last line shows how to test whether a value is present: the place alone does not say so.

### When the array was rotated

Problem: a sorted array was rotated, for example `[15, 18, 2, 3, 6, 12]`. Find a value in O(log n). The whole array is no longer sorted, but when you cut it in the middle, at least one half is. Find out which half is sorted, and check whether the value lies in its range.

```python
def search_rotated(values, wanted):
    low, high = 0, len(values) - 1
    while low <= high:
        middle = (low + high) // 2
        if values[middle] == wanted:
            return middle
        if values[low] <= values[middle]:
            if values[low] <= wanted < values[middle]:
                high = middle - 1
            else:
                low = middle + 1
        elif values[middle] < wanted <= values[high]:
            low = middle + 1
        else:
            high = middle - 1
    return -1


rotated = [15, 18, 2, 3, 6, 12]
print([search_rotated(rotated, n) for n in (18, 6, 4)])
```

Output:
```text
[1, 4, -1]
```

This version needs different values. With duplicates, such as `[1, 1, 1, 2, 1]`, the two ends and the middle can be equal, and then nobody can tell which half is sorted. The worst case becomes O(n).

### Searching for an answer, not for an item

Binary search needs no array. It needs a question whose answer changes only once, from no to yes, as a number grows. "Can the ship carry everything in 5 days if it takes w tons?" is no for small w and yes from some w on. Search for that border among the numbers. This is called **binary search on the answer**, and the exercise uses it.

### Exercise

Packages with the weights `[3, 2, 2, 4, 1, 4]` must be shipped in this order within 3 days. Find the smallest daily capacity that works. Each day the ship takes packages in order until the next one no longer fits.

### Solution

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
        if days_needed(weights, middle) <= days:
            high = middle
        else:
            low = middle + 1
    return low


print(smallest_capacity([3, 2, 2, 4, 1, 4], 3))
```

Output:
```text
6
```

The capacity must be at least the heaviest package, and the sum of all is always enough. Between them the answer changes from no to yes only once. Each test costs O(n), and there are O(log S) tests, where S is the sum of the weights.

### Key points

- Binary search halves a sorted range, so it takes O(log n) steps.
- Learn the lower bound form: it handles duplicates and missing values.
- In a sorted array lookups are fast, but inserts and deletes are O(n).
- You can also search for the border where a yes-or-no question changes its answer.

### Questions

Question: What must be true before you can use binary search?
Answer: You need access by position in O(1) and an order that lets you throw away one half after one comparison. Usually that means a sorted array. More generally, there must be a yes-or-no question whose answer changes only once along the range.

Question: Why does a binary search loop sometimes never end?
Answer: The range did not get smaller in one step. The usual reason is `low = middle` with rounding down: when two items are left, middle equals low and nothing changes. Use `low = middle + 1`, or round up when you need `low = middle`.

Question: You must look up a value once in an unsorted array of a million items. Do you sort first?
Answer: No. Sorting costs O(n log n), and one linear search is O(n). Sorting, or building a hash set, pays off when many lookups follow.

Question: How do you count how often a value appears in a sorted array in O(log n)?
Answer: Find the first place that is not smaller than the value and the first place that is larger, with two binary searches. The difference is the count. In Python these are `bisect_left` and `bisect_right`.
