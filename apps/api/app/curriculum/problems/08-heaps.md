---
title: Heaps
summary: Keep the largest or smallest items at hand without sorting everything.
---

## Smash the heaviest stones
Level: basic
Function: last_stone(stones: int[]) -> int

Take the two heaviest stones and smash them together. If they weigh the same, both are gone. Otherwise a stone with the difference remains. Repeat until at most one stone is left. Return its weight, or 0 if none is left.

Cases:
[2, 7, 4, 1, 8, 1] => 1
[1] => 1
[3, 3] => 0
[10, 4, 2, 10] => 2
[] => 0

Hint: You need the largest item again and again, while new items arrive.
Approach: A max heap gives the two heaviest stones in O(log n) each. In Python, store negative weights because heapq is a min heap. Time O(n log n).

```python
import heapq


def last_stone(stones):
    heap = [-stone for stone in stones]
    heapq.heapify(heap)
    while len(heap) > 1:
        first, second = heapq.heappop(heap), heapq.heappop(heap)
        if first != second:
            heapq.heappush(heap, first - second)
    return -heap[0] if heap else 0
```

## The k-th largest number
Level: intermediate
Function: kth_largest(numbers: int[], k: int) -> int

Return the k-th largest number. Repeats count, so in `5 5 3` the second largest is 5. `k` is always valid.

Cases:
[3, 2, 1, 5, 6, 4], 2 => 5
[3, 2, 3, 1, 2, 4, 5, 5, 6], 4 => 4
[1], 1 => 1
[5, 5, 3], 2 => 5
[-1, -2, -3], 3 => -3

Hint: You do not need all numbers in order, only the k largest.
Approach: Keep a min heap with the k largest numbers so far. Its smallest item is the answer. Time O(n log k). Quickselect reaches O(n) on average but O(n^2) in a bad case.

```python
import heapq


def kth_largest(numbers, k):
    heap = []
    for number in numbers:
        heapq.heappush(heap, number)
        if len(heap) > k:
            heapq.heappop(heap)
    return heap[0]
```

## Most frequent numbers
Level: intermediate
Function: most_frequent(numbers: int[], k: int) -> int[]

Return the `k` numbers that appear most often, the most frequent first. If two appear equally often, the smaller number comes first.

Cases:
[1, 1, 1, 2, 2, 3], 2 => [1, 2]
[4], 1 => [4]
[5, 3, 5, 3, 8], 2 => [3, 5]
[7, 7, 8, 8, 9], 3 => [7, 8, 9]
[-1, -1, 2], 1 => [-1]

Hint: Count first. Then you only need the top k of the counts.
Approach: Count with a map, then keep the best k with a heap in O(n log k), or sort the counts in O(n log n). Say which one you chose and why.

```python
import heapq


def most_frequent(numbers, k):
    counts = {}
    for number in numbers:
        counts[number] = counts.get(number, 0) + 1
    return heapq.nsmallest(k, counts, key=lambda number: (-counts[number], number))
```

## Rooms for all meetings
Level: intermediate
Function: rooms_needed(meetings: int[][]) -> int

Each meeting is a pair of start and end time. A room is free again at the exact end time. Return the smallest number of rooms that fits all the meetings.

Cases:
[[0, 30], [5, 10], [15, 20]] => 2
[[7, 10], [2, 4]] => 1
[] => 0
[[1, 5], [5, 9]] => 1
[[1, 10], [2, 7], [3, 19], [8, 12], [10, 20]] => 3

Hint: Go through the meetings by start time. Which room is free first?
Approach: Sort by start time and keep a min heap of end times. If the earliest end is not after the next start, reuse that room. The heap's size is the number of rooms. Time O(n log n).

```python
import heapq


def rooms_needed(meetings):
    ends = []
    for start, end in sorted(meetings):
        if ends and ends[0] <= start:
            heapq.heapreplace(ends, end)
        else:
            heapq.heappush(ends, end)
    return len(ends)
```

## Middle value of a stream
Level: advanced
Function: running_medians(numbers: int[]) -> int[]

Numbers arrive one at a time. After each one, note the middle value of all the numbers so far. When their count is even, use the lower of the two middle values. Return all the notes.

Cases:
[5, 15, 1, 3] => [5, 5, 5, 3]
[2] => [2]
[1, 2, 3, 4, 5] => [1, 1, 2, 2, 3]
[9, 7, 5, 3] => [9, 7, 7, 5]
[4, 4, 4] => [4, 4, 4]

Hint: You only need the values around the middle, not the full order.
Hint: Keep the lower half in one heap and the upper half in another.
Approach: A max heap holds the lower half and a min heap the upper half. Keep their sizes equal, or the lower half one larger, so the answer is always on top of the lower half. Each number costs O(log n).

```python
import heapq


def running_medians(numbers):
    lower, upper, notes = [], [], []
    for number in numbers:
        heapq.heappush(upper, -heapq.heappushpop(lower, -number))
        if len(upper) > len(lower):
            heapq.heappush(lower, -heapq.heappop(upper))
        notes.append(-lower[0])
    return notes
```
