---
title: Binary search
summary: Halve the range, in sorted lists and in ranges of possible answers.
---

## Find in a sorted list
Level: basic
Function: find_position(numbers: int[], target: int) -> int

`numbers` is sorted from small to large and has no repeats. Return the position of `target`, or -1 if it is missing. Do it in O(log n) time.

Cases:
[-1, 0, 3, 5, 9, 12], 9 => 4
[-1, 0, 3, 5, 9, 12], 2 => -1
[5], 5 => 0
[], 1 => -1
[1, 3], 3 => 1
[1, 3], 0 => -1

Hint: Compare the middle number with the target. Which half can you drop?
Approach: Keep a range that could still hold the target and cut it in half each time. Decide early whether the end of the range is included, and stay with that choice. Time O(log n).

```python
def find_position(numbers, target):
    low, high = 0, len(numbers) - 1
    while low <= high:
        middle = (low + high) // 2
        if numbers[middle] == target:
            return middle
        if numbers[middle] < target:
            low = middle + 1
        else:
            high = middle - 1
    return -1
```

## Where the new book goes
Level: basic
Function: shelf_place(books: int[], book: int) -> int

`books` holds the numbers of the books on a shelf, sorted from small to large. Repeats are possible. Return the position at which `book` must be put so that the shelf stays sorted. If the same number is already there, use the place before the first of them. Do it in O(log n) time.

Cases:
[10, 20, 30], 25 => 2
[10, 20, 30], 10 => 0
[], 4 => 0
[5], 6 => 1
[3, 3, 3], 3 => 0
[1, 4, 4, 9], 100 => 4
[-7, -2, 0, 8], -9 => 0
[0, 3, 6, 9, 12, 15, 18, 21, 24, 27, 30, 33, 36, 39, 42, 45, 48, 51, 54, 57, 60, 63, 66, 69, 72, 75, 78, 81, 84, 87, 90, 93, 96, 99, 102, 105, 108, 111, 114, 117, 120, 123, 126, 129, 132, 135, 138, 141, 144, 147, 150, 153, 156, 159, 162, 165, 168, 171, 174, 177], 100 => 34

Hint: The answer can also be the place after the last book.
Approach: Look for the first position whose number is at least the new one. Keep a half open range that starts as 0 up to n, with n included as a possible answer. If the middle number is too small, the answer lies behind it, otherwise the middle itself is still possible. The loop ends when one place is left. Time O(log n). Leaving out n as an answer fails for the largest book.

```python
def shelf_place(books, book):
    low, high = 0, len(books)
    while low < high:
        middle = (low + high) // 2
        if books[middle] < book:
            low = middle + 1
        else:
            high = middle
    return low
```

## Side of the largest square floor
Level: basic
Function: square_side(tiles: int) -> int

You have `tiles` square tiles and lay a square floor with as many tiles in each row as there are rows. Tiles may be left over. Return the largest possible number of rows. `tiles` is zero or more. Do not use a square root function.

Cases:
10 => 3
16 => 4
0 => 0
1 => 1
3 => 1
999999 => 999
2147395600 => 46340
2147483647 => 46340

Hint: If a floor with 7 rows fits, what do you know about 6 rows?
Approach: The needed tiles only grow with the number of rows, so binary search the last number of rows whose square still fits. Time O(log n), while counting up takes O(sqrt n) steps. With fixed size integers, middle * middle can overflow, so use a larger type or compare middle with tiles / middle.

```python
def square_side(tiles):
    low, high = 0, tiles
    while low < high:
        middle = (low + high + 1) // 2
        if middle * middle <= tiles:
            low = middle
        else:
            high = middle - 1
    return low
```

## The day the tests broke
Level: basic
Function: first_broken(days: int[]) -> int

The tests of a project ran once a day. `days` holds a 0 for each day on which they passed and a 1 for each day on which they failed. Once they fail, they fail on all later days. Return the position of the first failing day, or -1 if they never failed. Look at as few days as possible.

Cases:
[0, 0, 0, 1, 1] => 3
[0, 0] => -1
[1] => 0
[0] => -1
[] => -1
[1, 1, 1] => 0
[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1] => 59
[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1] => 33

Hint: You see a failure on some day. Which days can you forget?
Approach: All zeros come before all ones, so the first one can be found by halving the range. A failing middle day may itself be the answer, so keep it in the range, and drop a passing day together with everything before it. If the search ends after the last day, nothing failed. Time O(log n). Tools that search a project history for a bad change work the same way.

```python
def first_broken(days):
    low, high = 0, len(days)
    while low < high:
        middle = (low + high) // 2
        if days[middle]:
            high = middle
        else:
            low = middle + 1
    return low if low < len(days) else -1
```

## First and last place
Level: intermediate
Function: first_and_last(numbers: int[], target: int) -> int[]

`numbers` is sorted from small to large and can hold repeats. Return the first and last position of `target`, or `-1 -1` if it is missing. Do it in O(log n) time.

Cases:
[5, 7, 7, 8, 8, 10], 8 => [3, 4]
[5, 7, 7, 8, 8, 10], 6 => [-1, -1]
[], 0 => [-1, -1]
[2, 2, 2], 2 => [0, 2]
[1], 1 => [0, 0]

Hint: Search for the first position whose value is at least the target.
Hint: The last position comes from the same search for target + 1.
Approach: One function finds the first position with a value of at least x. Call it for the target and for target + 1. Time O(log n). Stepping outward from one match would be O(n) when all values are equal.

```python
def first_and_last(numbers, target):
    def first_at_least(value):
        low, high = 0, len(numbers)
        while low < high:
            middle = (low + high) // 2
            if numbers[middle] < value:
                low = middle + 1
            else:
                high = middle
        return low

    start = first_at_least(target)
    if start == len(numbers) or numbers[start] != target:
        return [-1, -1]
    return [start, first_at_least(target + 1) - 1]
```

## Search a rotated list
Level: intermediate
Function: search_rotated(numbers: int[], target: int) -> int

A sorted list without repeats was cut at some place and the two parts were swapped, so `1 2 3 4 5` may have become `4 5 1 2 3`. Return the position of `target` in the new list, or -1. Do it in O(log n) time.

Cases:
[4, 5, 6, 7, 0, 1, 2], 0 => 4
[4, 5, 6, 7, 0, 1, 2], 3 => -1
[1], 0 => -1
[3, 1], 1 => 1
[5, 1, 3], 5 => 0
[1, 2, 3, 4], 4 => 3

Hint: Cut the list in the middle. At least one half is still sorted.
Hint: Check whether the target lies inside the sorted half.
Approach: At each step find the sorted half by comparing its ends. If the target is within it, search there, otherwise search the other half. Time O(log n).

```python
def search_rotated(numbers, target):
    low, high = 0, len(numbers) - 1
    while low <= high:
        middle = (low + high) // 2
        if numbers[middle] == target:
            return middle
        if numbers[low] <= numbers[middle]:
            if numbers[low] <= target < numbers[middle]:
                high = middle - 1
            else:
                low = middle + 1
        elif numbers[middle] < target <= numbers[high]:
            low = middle + 1
        else:
            high = middle - 1
    return -1
```

## The coldest hour in a shifted record
Level: intermediate
Function: shifted_minimum(record: int[]) -> int

A list of different numbers was sorted from small to large. Then some numbers from its front, maybe none, were moved to its back in the same order. You get the result as `record`, which is not empty. Return the smallest number. Do it in O(log n) time.

Cases:
[14, 18, 21, 3, 9] => 3
[2, 6, 7] => 2
[5] => 5
[8, 1] => 1
[1, 8] => 1
[30, 40, 50, 60, 10, 20] => 10
[-1, 0, -9, -8, -4] => -9
[41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, -20, -19, -18, -17, -16, -15, -14, -13, -12, -11, -10, -9, -8, -7, -6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40] => -20

Hint: Compare the middle number with the last one. What does each result tell you?
Approach: If the middle number is larger than the last number of the range, the drop lies to the right of the middle. Otherwise the part from the middle to the end is sorted, so the smallest is the middle or lies before it. Halve the range until one number is left. Time O(log n). Comparing with the first number instead goes wrong when nothing was moved.

```python
def shifted_minimum(record):
    low, high = 0, len(record) - 1
    while low < high:
        middle = (low + high) // 2
        if record[middle] > record[high]:
            low = middle + 1
        else:
            high = middle
    return record[low]
```

## Find a price in the table
Level: intermediate
Function: price_in_table(table: int[][], price: int) -> bool

Every row of `table` is sorted from small to large, and the first number of each row is larger than the last number of the row before. All rows have the same length, which is at least 1. Return true if `price` is in the table. Do it in O(log(rows * columns)) time.

Cases:
[[2, 5, 8], [11, 14, 17]], 14 => true
[[2, 5, 8], [11, 14, 17]], 9 => false
[], 3 => false
[[6]], 6 => true
[[1], [4], [9]], 9 => true
[[1, 3, 5, 7]], 0 => false
[[-9, -8], [-5, 0], [2, 3]], -5 => true
[[0, 2, 4, 6, 8, 10, 12, 14, 16, 18], [20, 22, 24, 26, 28, 30, 32, 34, 36, 38], [40, 42, 44, 46, 48, 50, 52, 54, 56, 58], [60, 62, 64, 66, 68, 70, 72, 74, 76, 78], [80, 82, 84, 86, 88, 90, 92, 94, 96, 98], [100, 102, 104, 106, 108, 110, 112, 114, 116, 118]], 87 => false

Hint: Write the rows one after another. What kind of list do you get?
Approach: Read as one long line, the table is sorted. Search positions from 0 to rows * columns, and turn a position into a cell: the row is the position divided by the number of columns, and the column is the remainder. Time O(log(rows * columns)), memory O(1). Dividing by the number of rows instead of columns is a common slip that a square table hides.

```python
def price_in_table(table, price):
    if not table:
        return False
    columns = len(table[0])
    low, high = 0, len(table) * columns - 1
    while low <= high:
        middle = (low + high) // 2
        value = table[middle // columns][middle % columns]
        if value == price:
            return True
        if value < price:
            low = middle + 1
        else:
            high = middle - 1
    return False
```

## The smallest truck for the job
Level: intermediate
Function: smallest_truck(boxes: int[], trips: int) -> int

`boxes` holds the weights of boxes that must be moved in the given order. One truck makes at most `trips` trips, and on each trip it takes the next boxes in the row, as long as their total is not above its limit. Return the smallest limit that is enough to move all boxes. All weights are above 0, there is at least one box, and `trips` is at least 1.

Cases:
[4, 2, 7, 3, 5], 3 => 8
[6, 1, 1], 9 => 6
[5], 1 => 5
[1, 2, 3, 4], 1 => 10
[3, 3, 3, 3], 2 => 6
[1, 1, 1, 9, 1, 1], 3 => 9
[10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000, 10000000], 7 => 90000000
[254, 94, 286, 111, 415, 465, 165, 151, 165, 412, 355, 15, 249, 184, 184, 34, 208, 237, 169, 499, 86, 172, 324, 4, 458, 258, 353, 47, 326, 90, 173, 14, 222, 413, 74, 66, 374, 207, 152, 464, 150, 378, 433, 175, 226, 164, 317, 191, 390, 420, 322, 321, 92, 401, 366, 315, 133, 215, 209, 120], 8 => 1941

Hint: For one fixed limit, how do you find the number of trips?
Hint: The limit lies between the heaviest box and the total weight.
Approach: For a given limit, fill each trip as far as possible, which needs the fewest trips. More room never needs more trips, so binary search the limit. Start at the heaviest box, because a smaller truck can never carry it, and end at the sum. Time O(n log(sum)), memory O(1). Splitting work into parts so that the largest part is as small as possible is the same problem.

```python
def smallest_truck(boxes, trips):
    def trips_needed(limit):
        count, load = 1, 0
        for box in boxes:
            if load + box > limit:
                count, load = count + 1, 0
            load += box
        return count

    low, high = max(boxes), sum(boxes)
    while low < high:
        limit = (low + high) // 2
        if trips_needed(limit) <= trips:
            high = limit
        else:
            low = limit + 1
    return low
```

## The glove without a partner
Level: intermediate
Function: lone_glove(gloves: int[]) -> int

`gloves` is sorted from small to large. Every number appears exactly twice, except one that appears once. Return that one. Do it in O(log n) time.

Cases:
[1, 1, 4, 6, 6] => 4
[3, 5, 5] => 3
[8] => 8
[2, 2, 9] => 9
[-4, -4, -1, -1, 0, 7, 7] => 0
[0, 0, 1, 1, 2, 2, 3, 3, 4] => 4
[-1, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13, 14, 14, 15, 15, 16, 16, 17, 17, 18, 18, 19, 19, 20, 20, 21, 21, 22, 22, 23, 23, 24, 24, 25, 25, 26, 26, 27, 27, 28, 28, 29, 29, 30, 30, 31, 31, 32, 32, 33, 33, 34, 34, 35, 35, 36, 36, 37, 37, 38, 38, 39, 39] => -1
[0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13, 14, 14, 15, 15, 16, 16, 17, 17, 18, 18, 19, 19, 20, 20, 21, 21, 22, 22, 23, 23, 24, 24, 25, 25, 26, 26, 27, 27, 28, 28, 29, 29, 30, 30, 31, 31, 32, 32, 33, 33, 34, 34, 35, 35, 36, 36, 37, 37, 38, 38, 39, 39, 100] => 100

Hint: Before the lone glove, at which positions do pairs start? And after it?
Approach: Before the single number, pairs start at even positions. After it, they start at odd ones. Take an even middle position: if its right neighbour is equal, everything up to there is complete and the answer lies behind the pair, otherwise it is here or before. Time O(log n). XOR over all numbers is also correct but takes O(n), and misses the point that the list is sorted.

```python
def lone_glove(gloves):
    low, high = 0, len(gloves) - 1
    while low < high:
        middle = (low + high) // 2
        middle -= middle % 2
        if gloves[middle] == gloves[middle + 1]:
            low = middle + 2
        else:
            high = middle
    return gloves[low]
```

## The price at that moment
Level: intermediate
Function: prices_at(changes: int[][], moments: int[]) -> int[]

Each change is a pair of a time and the new price from that time on. `changes` is sorted by time, and no time appears twice. For each number in `moments`, return the price that is valid at that time, or -1 if there was no price yet. A new price is already valid at its own time.

Cases:
[[10, 5], [20, 8]], [15, 20, 3] => [5, 8, -1]
[[1, 100]], [1, 2, 0] => [100, 100, -1]
[], [7] => [-1]
[[3, 9]], [] => []
[[2, 4], [4, 4], [6, 1]], [6, 5, 4, 3, 2, 1] => [1, 4, 4, 4, 4, -1]
[[0, 0], [5, 0]], [0, 4, 9] => [0, 0, 0]
[[0, 0], [4, 12], [8, 24], [12, 36], [16, 48], [20, 10], [24, 22], [28, 34], [32, 46], [36, 8], [40, 20], [44, 32], [48, 44], [52, 6], [56, 18], [60, 30], [64, 42], [68, 4], [72, 16], [76, 28], [80, 40], [84, 2], [88, 14], [92, 26], [96, 38], [100, 0], [104, 12], [108, 24], [112, 36], [116, 48], [120, 10], [124, 22], [128, 34], [132, 46], [136, 8], [140, 20], [144, 32], [148, 44], [152, 6], [156, 18]], [159, 80, 79, 0, 1, 1000000] => [18, 40, 28, 0, 0, 18]

Hint: You need the last change that is not after the moment.
Approach: For each moment, binary search the first change that comes later. The change just before it holds the answer, and if there is none, the answer is -1. Each question costs O(log n) and no extra memory. Walking through all changes for each moment costs O(n) each. The edge to test is a moment that equals the time of a change.

```python
def prices_at(changes, moments):
    prices = []
    for moment in moments:
        low, high = 0, len(changes)
        while low < high:
            middle = (low + high) // 2
            if changes[middle][0] <= moment:
                low = middle + 1
            else:
                high = middle
        prices.append(changes[low - 1][1] if low else -1)
    return prices
```

## Slowest speed that finishes in time
Level: advanced
Function: slowest_speed(piles: int[], hours: int) -> int

Each hour you pick one pile and handle up to `speed` items from it. If the pile has fewer items left, the rest of that hour is lost. Return the smallest whole speed that clears all `piles` within `hours`. There are at least as many hours as piles.

Cases:
[3, 6, 7, 11], 8 => 4
[30, 11, 23, 4, 20], 5 => 30
[30, 11, 23, 4, 20], 6 => 23
[1], 1 => 1
[10], 4 => 3

Hint: If one speed is fast enough, what do you know about every higher speed?
Hint: Search the range of possible speeds, not the piles.
Approach: The needed hours only go down as the speed goes up, so binary search the speed between 1 and the largest pile. Each check adds up the rounded up hours. Time O(n log m), where m is the largest pile.

```python
def slowest_speed(piles, hours):
    low, high = 1, max(piles)
    while low < high:
        speed = (low + high) // 2
        if sum((pile + speed - 1) // speed for pile in piles) <= hours:
            high = speed
        else:
            low = speed + 1
    return low
```

## The middle of two sorted lists
Level: advanced
Function: joint_middle(first: int[], second: int[]) -> int

Both lists are sorted from small to large, and together they hold at least one number. Imagine all numbers in one sorted list. Return the number in the middle, or the lower of the two middle numbers if the total count is even. Aim for O(log n) time, without joining the lists.

Cases:
[1, 8], [5] => 5
[2, 4], [6, 9] => 4
[], [3] => 3
[7, 7], [] => 7
[1, 2, 3, 4, 5, 6], [0] => 3
[10, 20, 30], [1, 2, 3, 4] => 4
[-5, 3, 3, 3], [3, 3, 9] => 3
[0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32, 34, 36, 38, 40, 42, 44, 46, 48, 50, 52, 54, 56, 58, 60, 62, 64, 66, 68, 70, 72, 74, 76, 78, 80, 82, 84, 86, 88, 90, 92, 94, 96, 98], [41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79] => 56

Hint: The lower half takes some numbers from the first list and the rest from the second. One choice fixes the other.
Hint: The split is right when no number of the lower half is larger than one of the upper half.
Approach: Let half be the size of the lower half. Binary search how many numbers it takes from the shorter list, and take the rest from the other. If the last number taken from the longer list is above the next one in the shorter list, take more from the shorter list. At the right split, the answer is the larger of the two last taken numbers. Time O(log of the shorter length), memory O(1). An end without a number counts as minus infinity.

```python
def joint_middle(first, second):
    if len(first) > len(second):
        first, second = second, first
    half = (len(first) + len(second) + 1) // 2
    low, high = 0, len(first)
    while low < high:
        taken = (low + high) // 2
        if second[half - taken - 1] > first[taken]:
            low = taken + 1
        else:
            high = taken
    last_first = first[low - 1] if low else float("-inf")
    last_second = second[half - low - 1] if half > low else float("-inf")
    return max(last_first, last_second)
```

## Benches far apart
Level: advanced
Function: widest_gap(spots: int[], benches: int) -> int

`spots` holds the different positions along a path where a bench can stand, in any order. Place `benches` benches on different spots so that the smallest distance between any two of them is as large as possible. Return that distance. There are at least 2 benches and at least as many spots.

Cases:
[1, 4, 9, 12], 3 => 3
[5, 0], 2 => 5
[3, 1, 2], 3 => 1
[0, 10, 11, 12, 20], 3 => 10
[7, 100, 1, 50, 93], 2 => 99
[1, 2, 3, 4, 5, 6, 7, 8, 9], 4 => 2
[0, 1000000000, 999999999, 1], 3 => 1
[0, 1, 4, 9, 16, 25, 36, 49, 64, 81, 100, 121, 144, 169, 196, 225, 256, 289, 324, 361, 400, 441, 484, 529, 576, 625, 676, 729, 784, 841, 900, 961, 1024, 1089, 1156, 1225, 1296, 1369, 1444, 1521, 1600, 1681, 1764, 1849, 1936], 6 => 365

Hint: Suppose someone claims that a distance of 10 is possible. How do you check it quickly?
Hint: If 10 is possible, then 9 is possible too.
Approach: To test a distance, sort the spots, put the first bench on the first spot, and then use each spot that is far enough from the last bench. Going left first is safe, because it leaves the most room. Since smaller distances are always easier, binary search the largest one that works. Time O(n log n + n log(range)), memory O(1) besides the sorting. Trying all choices of spots grows far too fast.

```python
def widest_gap(spots, benches):
    spots.sort()

    def fits(distance):
        placed, last = 1, spots[0]
        for spot in spots:
            if spot - last >= distance:
                placed, last = placed + 1, spot
        return placed >= benches

    low, high = 1, spots[-1] - spots[0]
    while low < high:
        distance = (low + high + 1) // 2
        if fits(distance):
            low = distance
        else:
            high = distance - 1
    return low
```

## The k-th number in a times table
Level: advanced
Function: times_table_number(rows: int, columns: int, k: int) -> int

A times table has `rows` rows and `columns` columns, and the cell in row `r` and column `c` holds `r * c`, both counted from 1. Write all the numbers of the table in one sorted list, with repeats. Return number `k` of that list, counted from 1. `k` is always valid. The table can be far too large to write down.

Cases:
2, 3, 4 => 3
3, 4, 6 => 4
1, 1, 1 => 1
1, 10, 7 => 7
6, 6, 18 => 10
9, 9, 40 => 18
30000, 30000, 400000000 => 139742112
40000, 25, 999999 => 999975

Hint: How many numbers in row r are at most x? You can calculate it.
Hint: For which x is the count for the first time at least k?
Approach: Binary search the value, not the position. In row r there are min(x / r, columns) numbers that are at most x, so counting takes one pass over the rows. The smallest x with a count of at least k is the answer, and it is always a number of the table, because the count only grows at such values. Time O(rows * log(rows * columns)), memory O(1). Use the smaller side as the rows.

```python
def times_table_number(rows, columns, k):
    rows, columns = min(rows, columns), max(rows, columns)

    def count(limit):
        return sum(min(limit // row, columns) for row in range(1, rows + 1))

    low, high = 1, rows * columns
    while low < high:
        middle = (low + high) // 2
        if count(middle) >= k:
            high = middle
        else:
            low = middle + 1
    return low
```
