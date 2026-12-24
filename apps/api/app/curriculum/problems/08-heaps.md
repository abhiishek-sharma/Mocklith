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

## Join the cables
Level: basic
Function: cable_cost(lengths: int[]) -> int

You join cables until only one is left. Joining two cables costs as much as their two lengths together, and the new cable is as long as both. Return the smallest total cost. With zero or one cable the cost is 0.

Cases:
[4, 3, 2] => 14
[5, 9] => 14
[] => 0
[7] => 0
[1, 1, 1, 1] => 8
[1, 2, 3, 4, 5] => 33
[8, 1, 8, 1, 8] => 54
[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59] => 9984

Hint: A cable that is joined early is paid for again in every later step.
Approach: Always join the two shortest cables, because their lengths are counted most often. A min heap gives the two shortest and takes the new cable back, each in O(log n). Time O(n log n), memory O(n). Sorting once and joining from the front is wrong, because the new cable can be longer than the ones that wait. The best code for letters in file compression is built with the same idea.

```python
import heapq


def cable_cost(lengths):
    heapq.heapify(lengths)
    cost = 0
    while len(lengths) > 1:
        joined = heapq.heappop(lengths) + heapq.heappop(lengths)
        cost += joined
        heapq.heappush(lengths, joined)
    return cost
```

## The score to beat
Level: basic
Function: scores_to_beat(scores: int[], places: int) -> int[]

Players finish a game one after the other, and only the best `places` scores win a prize. After each new score, note the lowest score that wins a prize at that moment, or -1 as long as there are fewer than `places` scores. Repeats count each time. Return all the notes. `places` is at least 1, and scores are zero or more.

Cases:
[5, 8, 3, 9], 2 => [-1, 5, 5, 8]
[4, 2], 1 => [4, 4]
[], 3 => []
[7, 7, 7], 2 => [-1, 7, 7]
[1, 2], 5 => [-1, -1]
[9, 8, 7, 6, 5], 3 => [-1, -1, 7, 7, 7]
[0, 1, 2, 3, 4], 3 => [-1, -1, 0, 1, 2]
[518, 859, 464, 346, 571, 544, 393, 490, 854, 17, 163, 152, 461, 688, 781, 862, 620, 1, 927, 324, 295, 737, 366, 226, 312, 698, 135, 617, 77, 216, 526, 768, 305, 896, 593, 572, 984, 184, 879, 797, 735, 338, 189, 393, 910, 920, 790, 239, 665, 843, 459, 251, 713, 458, 18, 570, 935, 982, 733, 749], 7 => [-1, -1, -1, -1, -1, -1, 346, 393, 464, 464, 464, 464, 464, 490, 518, 544, 571, 571, 620, 620, 620, 688, 688, 688, 688, 698, 698, 698, 698, 698, 698, 737, 737, 768, 768, 768, 781, 781, 854, 854, 854, 854, 854, 854, 859, 862, 862, 862, 862, 862, 862, 862, 862, 862, 862, 862, 879, 896, 896, 896]

Hint: Which scores can you forget for good?
Approach: Keep the best scores so far in a min heap that never holds more than `places` items. The top is the lowest one that still wins. A new score goes in, and if the heap is too large, the smallest goes out. Each score costs O(log places), and the memory is O(places). Sorting everything after each score would be far more work.

```python
import heapq


def scores_to_beat(scores, places):
    best = []
    notes = []
    for score in scores:
        heapq.heappush(best, score)
        if len(best) > places:
            heapq.heappop(best)
        notes.append(best[0] if len(best) == places else -1)
    return notes
```

## The nearest charging points
Level: basic
Function: nearest_points(points: int[][], k: int) -> int[][]

Each point is a pair `x y` on a map, and you stand at `0 0`. Return the `k` nearest points by straight distance, the nearest first. If two points are equally far away, the one with the smaller `x` comes first, and then the one with the smaller `y`. All points are different, and `k` is not larger than their number.

Cases:
[[3, 1], [0, 2], [5, 5]], 2 => [[0, 2], [3, 1]]
[[1, 1], [-1, 1], [1, -1]], 3 => [[-1, 1], [1, -1], [1, 1]]
[[4, 4]], 1 => [[4, 4]]
[], 0 => []
[[0, 0], [9, 9]], 1 => [[0, 0]]
[[6, 0], [5, 4], [0, -6], [4, 4]], 2 => [[4, 4], [0, -6]]
[[-3, -3], [-3, -2], [-3, -1], [-3, 0], [-3, 1], [-3, 2], [-2, -3], [-2, -2], [-2, -1], [-2, 0], [-2, 1], [-2, 2], [-1, -3], [-1, -2], [-1, -1], [-1, 0], [-1, 1], [-1, 2], [0, -3], [0, -2], [0, -1], [0, 0], [0, 1], [0, 2], [1, -3], [1, -2], [1, -1], [1, 0], [1, 1], [1, 2], [2, -3], [2, -2], [2, -1], [2, 0], [2, 1], [2, 2], [3, -3], [3, -2], [3, -1], [3, 0], [3, 1], [3, 2]], 9 => [[0, 0], [-1, 0], [0, -1], [0, 1], [1, 0], [-1, -1], [-1, 1], [1, -1], [1, 1]]

Hint: Do you need the square root to compare two distances?
Approach: Compare x * x + y * y, because the square root does not change the order and would only add rounding errors. Keep the k best points in a heap in O(n log k), or sort all points in O(n log n), which is fine when k is close to n. The key holds the squared distance, then x, then y, so ties are settled as asked.

```python
import heapq


def nearest_points(points, k):
    return heapq.nsmallest(k, points, key=lambda p: (p[0] * p[0] + p[1] * p[1], p[0], p[1]))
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

## One list from many sorted lists
Level: intermediate
Function: join_sorted(rows: int[][]) -> int[]

Every row is sorted from small to large. Rows can have different lengths, and a row can be empty. Return all numbers of all rows in one sorted list. Use the fact that the rows are sorted already.

Cases:
[[2, 7], [1, 9], [5]] => [1, 2, 5, 7, 9]
[[4, 4], [4]] => [4, 4, 4]
[] => []
[[], [3]] => [3]
[[-5, 0, 5]] => [-5, 0, 5]
[[10], [8], [6], [4], [2]] => [2, 4, 6, 8, 10]
[[1, 2, 3], [], [0, 9], [-1, 2, 2]] => [-1, 0, 1, 2, 2, 2, 3, 9]
[[0, 7, 14, 21, 28, 35, 42, 49, 56], [1, 8, 15, 22, 29, 36, 43, 50, 57], [2, 9, 16, 23, 30, 37, 44, 51, 58], [3, 10, 17, 24, 31, 38, 45, 52, 59], [4, 11, 18, 25, 32, 39, 46, 53], [5, 12, 19, 26, 33, 40, 47, 54], [6, 13, 20, 27, 34, 41, 48, 55]] => [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59]

Hint: Which numbers can be the next one in the answer? There are only as many as rows.
Approach: Put the first number of each row in a min heap, together with its row and place. Take the smallest, add it to the answer, and put in the next number of the same row. With n numbers in k rows this takes O(n log k) time and O(k) extra memory. Joining the rows one after the other takes up to O(n * k). Joining them in pairs is as fast as the heap.

```python
import heapq


def join_sorted(rows):
    heap = [(row[0], i, 0) for i, row in enumerate(rows) if row]
    heapq.heapify(heap)
    joined = []
    while heap:
        number, i, place = heapq.heappop(heap)
        joined.append(number)
        if place + 1 < len(rows[i]):
            heapq.heappush(heap, (rows[i][place + 1], i, place + 1))
    return joined
```

## The cheapest menus
Level: intermediate
Function: cheapest_menus(mains: int[], drinks: int[], k: int) -> int[]

A menu is one main dish and one drink, and its price is the sum of both. `mains` and `drinks` hold the prices, both sorted from small to large. Return the prices of the `k` cheapest menus, from small to large. Menus with the same price count separately. If there are fewer than `k` menus, return the prices of all of them. The lists can be long, so do not build every menu.

Cases:
[4, 6, 9], [1, 3], 3 => [5, 7, 7]
[2], [2, 5], 5 => [4, 7]
[], [1, 2], 2 => []
[1, 1], [1, 1], 3 => [2, 2, 2]
[1, 2, 3], [10, 20, 30], 0 => []
[1, 5, 6], [2, 2, 9], 6 => [3, 3, 7, 7, 8, 8]
[0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100, 105, 110, 115, 120, 125, 130, 135, 140, 145, 150, 155, 160, 165, 170, 175, 180, 185, 190, 195, 200, 205, 210, 215, 220, 225, 230, 235, 240, 245, 250, 255, 260, 265, 270, 275, 280, 285, 290, 295], [0, 7, 14, 21, 28, 35, 42, 49, 56, 63, 70, 77, 84, 91, 98, 105, 112, 119, 126, 133, 140, 147, 154, 161, 168, 175, 182, 189, 196, 203, 210, 217, 224, 231, 238, 245, 252, 259, 266, 273, 280, 287, 294, 301, 308, 315, 322, 329, 336, 343, 350, 357, 364, 371, 378, 385, 392, 399, 406, 413], 12 => [0, 5, 7, 10, 12, 14, 15, 17, 19, 20, 21, 22]

Hint: The cheapest menu is clear. Which menus can be the second cheapest?
Approach: Start with every useful main dish and the first drink in a min heap. Each time you take the cheapest menu, put in the same main dish with the next drink. The lists are sorted, so the next cheapest menu is always in the heap. Only the first k mains can matter. Time O(k log k), memory O(k), against O(n * m) for building all menus.

```python
import heapq


def cheapest_menus(mains, drinks, k):
    if not drinks:
        return []
    heap = [(price + drinks[0], i, 0) for i, price in enumerate(mains[:k])]
    prices = []
    while heap and len(prices) < k:
        price, i, j = heapq.heappop(heap)
        prices.append(price)
        if j + 1 < len(drinks):
            heapq.heappush(heap, (mains[i] + drinks[j + 1], i, j + 1))
    return prices
```

## Exercises with a rest between
Level: intermediate
Function: training_time(exercises: int[], rest: int) -> int

Each number in `exercises` is the kind of one exercise, and each exercise takes one minute. You choose the order. Between two exercises of the same kind, at least `rest` other minutes must pass, with other exercises or with a break. Return the smallest number of minutes to finish them all. `rest` is zero or more.

Cases:
[1, 1, 2], 2 => 4
[1, 2, 1, 2], 1 => 4
[], 3 => 0
[5, 5, 5], 0 => 3
[5, 5, 5], 4 => 11
[1, 1, 1, 2, 2, 2, 3, 4], 2 => 8
[1, 1, 1, 1, 2, 3, 4, 5, 6, 7, 8, 9], 2 => 12
[1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3], 50 => 971

Hint: Which kind should you do next when several are allowed?
Hint: The kind with the most exercises fixes a frame. How many gaps does it leave?
Approach: Always do the allowed kind with the most exercises left. A max heap holds the kinds that are allowed now, and a queue holds the ones that rest, with the minute when they are free again. If nobody is allowed, jump to the next free minute. Time O(n log m) for m kinds. There is also a formula: with the highest count c, shared by t kinds, the answer is the larger of n and (c - 1) * (rest + 1) + t.

```python
import heapq
from collections import Counter, deque


def training_time(exercises, rest):
    allowed = [-count for count in Counter(exercises).values()]
    heapq.heapify(allowed)
    resting = deque()
    minute = 0
    while allowed or resting:
        if not allowed:
            minute = max(minute, resting[0][0])
        while resting and resting[0][0] <= minute:
            heapq.heappush(allowed, resting.popleft()[1])
        left = heapq.heappop(allowed) + 1
        minute += 1
        if left:
            resting.append((minute + rest, left))
    return minute
```

## One printer, many jobs
Level: intermediate
Function: print_order(jobs: int[][]) -> int[]

Job number `i` is a pair of the minute when it arrives and the minutes it takes. One printer handles one job at a time and never stops a job halfway. When it is free, it takes the shortest job that has arrived, and the one with the smaller number if two are equally short. If no job waits, it waits for the next one. Return the job numbers, counted from 0, in the order in which they are printed.

Cases:
[[0, 5], [1, 4], [2, 1]] => [0, 2, 1]
[[3, 2], [3, 2]] => [0, 1]
[] => []
[[9, 1]] => [0]
[[10, 1], [0, 2], [1, 9]] => [1, 2, 0]
[[5, 3], [0, 1], [5, 1], [6, 1]] => [1, 2, 3, 0]
[[0, 3], [0, 2], [0, 2], [0, 1]] => [3, 1, 2, 0]
[[0, 1], [2, 8], [4, 4], [6, 11], [8, 7], [10, 3], [12, 10], [14, 6], [16, 2], [1, 9], [3, 5], [5, 1], [7, 8], [9, 4], [11, 11], [13, 7], [15, 3], [0, 10], [2, 6], [4, 2], [6, 9], [8, 5], [10, 1], [12, 8], [14, 4], [16, 11], [1, 7], [3, 3], [5, 10], [7, 6], [9, 2], [11, 9], [13, 5], [15, 1], [0, 8], [2, 4], [4, 11], [6, 7], [8, 3], [10, 10]] => [0, 26, 11, 19, 22, 30, 5, 33, 8, 16, 27, 38, 2, 13, 24, 35, 10, 21, 32, 7, 18, 29, 4, 15, 37, 1, 12, 23, 34, 9, 20, 31, 6, 17, 28, 39, 3, 14, 25, 36]

Hint: Two questions come up all the time: who has arrived, and who is the shortest of them?
Approach: Sort the job numbers by arrival time. Move all jobs that have arrived into a min heap ordered by length and then by number, take the top one, and add its length to the clock. If the heap is empty, move the clock to the next arrival. Time O(n log n), memory O(n). Remember the original numbers before you sort, since the answer needs them.

```python
import heapq


def print_order(jobs):
    arrivals = sorted(range(len(jobs)), key=lambda job: jobs[job][0])
    waiting, order = [], []
    clock = coming = 0
    while len(order) < len(jobs):
        if not waiting:
            clock = max(clock, jobs[arrivals[coming]][0])
        while coming < len(jobs) and jobs[arrivals[coming]][0] <= clock:
            job = arrivals[coming]
            heapq.heappush(waiting, (jobs[job][1], job))
            coming += 1
        minutes, job = heapq.heappop(waiting)
        clock += minutes
        order.append(job)
    return order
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

## Fewest stops for fuel
Level: advanced
Function: fewest_stops(distance: int, tank: int, stations: int[][]) -> int

A truck drives `distance` kilometers and starts with `tank` liters. It uses one liter per kilometer, and there is no limit to how much it can hold. Each station is a pair of its place on the road, in kilometers from the start, and the liters it has. Stations are sorted by place, all of them before the goal. When the truck stops at a station, it takes all its fuel. Return the smallest number of stops, or -1 if the truck cannot arrive. Reaching a station or the goal with exactly 0 liters left is fine.

Cases:
50, 20, [[10, 5], [15, 30], [40, 10]] => 1
10, 10, [] => 0
10, 9, [] => -1
30, 10, [[12, 50]] => -1
60, 10, [[10, 10], [20, 20], [30, 30]] => 3
25, 10, [[10, 1], [11, 100]] => 2
90, 45, [[20, 22], [45, 45]] => 1
300, 10, [[10, 11], [20, 12], [30, 13], [40, 10], [50, 11], [60, 12], [70, 13], [80, 10], [90, 11], [100, 12], [110, 13], [120, 10], [130, 11], [140, 12], [150, 13], [160, 10], [170, 11], [180, 12], [190, 13], [200, 10], [210, 11], [220, 12], [230, 13], [240, 10], [250, 11], [260, 12], [270, 13], [280, 10], [290, 11]] => 25

Hint: You do not need to decide at the station. You can decide later that you did stop there.
Hint: When the fuel runs out, which passed station would you choose?
Approach: Drive on and put the fuel of each passed station in a max heap. Only when the next place is out of reach, take the largest amount passed so far, as if you had stopped there. The largest one gets you farthest, so no smaller number of stops can work. If the heap is empty, the goal cannot be reached. Time O(n log n), memory O(n). Treat the goal as a last station with no fuel, which saves extra code.

```python
import heapq


def fewest_stops(distance, tank, stations):
    passed = []
    reach, stops = tank, 0
    for place, liters in [*stations, [distance, 0]]:
        while reach < place:
            if not passed:
                return -1
            reach -= heapq.heappop(passed)
            stops += 1
        heapq.heappush(passed, -liters)
    return stops
```

## A price range that suits everyone
Level: advanced
Function: shared_range(wishes: int[][]) -> int[]

Every row of `wishes` holds the prices one person would accept, sorted from small to large. No row is empty, and there is at least one row. Find the shortest range from `low` to `high` that includes at least one price of every person. If several are equally short, take the one with the smallest `low`. Return `low` and `high`.

Cases:
[[2, 9, 14], [6, 10], [11, 20]] => [9, 11]
[[1, 5], [5, 8]] => [5, 5]
[[4]] => [4, 4]
[[1, 2, 3], [1, 2, 3]] => [1, 1]
[[1], [10], [5]] => [1, 10]
[[1, 4], [2, 5], [3, 6]] => [1, 3]
[[-9, -2, 7], [-5, 3], [0, 8]] => [-5, 0]
[[0, 3, 6, 9, 12, 15, 18, 21, 24, 27, 30, 33, 36, 39], [1, 5, 9, 13, 17, 21, 25, 29, 33, 37, 41, 45, 49, 53], [4, 9, 14, 19, 24, 29, 34, 39, 44, 49, 54, 59, 64, 69], [9, 15, 21, 27, 33, 39, 45, 51, 57, 63, 69, 75, 81, 87], [16, 23, 30, 37, 44, 51, 58, 65, 72, 79, 86, 93, 100, 107]] => [37, 39]

Hint: Take one price from each row. The range goes from the smallest to the largest of them.
Hint: Which of the chosen prices must change to make the range shorter?
Approach: Hold one price per row in a min heap and remember the largest one. The top and the largest form a range. Only moving the smallest price forward can make it shorter, so replace the top with the next price of the same row, and stop when that row has ended. Time O(n log k) for n prices in k rows, memory O(k). Because the low end only rises, keeping the first best range settles ties.

```python
import heapq


def shared_range(wishes):
    heap = [(row[0], i, 0) for i, row in enumerate(wishes)]
    heapq.heapify(heap)
    high = max(row[0] for row in wishes)
    best = [heap[0][0], high]
    while True:
        low, i, place = heap[0]
        if high - low < best[1] - best[0]:
            best = [low, high]
        if place + 1 == len(wishes[i]):
            return best
        following = wishes[i][place + 1]
        high = max(high, following)
        heapq.heapreplace(heap, (following, i, place + 1))
```

## The outline of a city
Level: advanced
Function: city_outline(buildings: int[][]) -> int[][]

Each building is `left right height`, a rectangle that stands on flat ground, with `left` smaller than `right` and a height above 0. Return the outline that you see from far away as a list of points `x height`, sorted by `x`: one point at each place where the height of the outline changes, with the new height. The last point has height 0. Two neighbouring points never have the same height.

Cases:
[[1, 5, 4], [3, 8, 6]] => [[1, 4], [3, 6], [8, 0]]
[[2, 4, 3], [4, 6, 3]] => [[2, 3], [6, 0]]
[] => []
[[0, 9, 2]] => [[0, 2], [9, 0]]
[[1, 9, 5], [3, 6, 2]] => [[1, 5], [9, 0]]
[[1, 2, 7], [4, 5, 7]] => [[1, 7], [2, 0], [4, 7], [5, 0]]
[[1, 5, 3], [1, 5, 8], [2, 3, 9], [5, 7, 1]] => [[1, 8], [2, 9], [3, 8], [5, 1], [7, 0]]
[[0, 40, 1], [1, 39, 2], [2, 38, 3], [3, 37, 4], [4, 36, 5], [5, 35, 6], [6, 34, 7], [7, 33, 8], [8, 32, 9], [9, 31, 10], [10, 30, 11], [11, 29, 12], [12, 28, 13], [13, 27, 14], [14, 26, 15], [15, 25, 16], [16, 24, 17], [17, 23, 18]] => [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 10], [10, 11], [11, 12], [12, 13], [13, 14], [14, 15], [15, 16], [16, 17], [17, 18], [23, 17], [24, 16], [25, 15], [26, 14], [27, 13], [28, 12], [29, 11], [30, 10], [31, 9], [32, 8], [33, 7], [34, 6], [35, 5], [36, 4], [37, 3], [38, 2], [39, 1], [40, 0]]

Hint: The height can change only at the left and right edges of buildings.
Hint: At any place, you need the tallest building that has not ended yet.
Approach: Go through all edges from left to right. Put each building in a max heap by height when it starts. Buildings that have ended are removed only once they come to the top, because then they would give a wrong height. After all changes at one x are done, compare the tallest height with the last point and add a new point if it differs. Time O(n log n), memory O(n). Handling the edges at the same x one by one would add false points.

```python
import heapq


def city_outline(buildings):
    buildings = sorted(buildings)
    standing = []
    outline = []
    started = 0
    for x in sorted({edge for left, right, _ in buildings for edge in (left, right)}):
        while started < len(buildings) and buildings[started][0] == x:
            _, right, height = buildings[started]
            heapq.heappush(standing, (-height, right))
            started += 1
        while standing and standing[0][1] <= x:
            heapq.heappop(standing)
        height = -standing[0][0] if standing else 0
        if not outline or outline[-1][1] != height:
            outline.append([x, height])
    return outline
```
