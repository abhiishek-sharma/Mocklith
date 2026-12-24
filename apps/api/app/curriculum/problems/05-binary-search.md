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
