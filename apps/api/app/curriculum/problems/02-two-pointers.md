---
title: Two pointers
summary: Walk a list from both ends, or with a slow and a fast position.
---

## Reads the same backwards
Level: basic
Function: is_palindrome(text: string) -> bool

Return true if `text` reads the same in both directions when you ignore everything except letters and digits, and treat capital and small letters as equal.

Cases:
"Never odd or even" => true
"Mocklith" => false
"" => true
"12, 21" => true
"a." => true
"0P" => false

Hint: Compare the first and last useful characters, then move inward.
Approach: Move one position from each end, skip characters that do not count, and stop at the first difference. Time O(n), no extra memory.

```python
def is_palindrome(text):
    left, right = 0, len(text) - 1
    while left < right:
        if not text[left].isalnum():
            left += 1
        elif not text[right].isalnum():
            right -= 1
        elif text[left].lower() != text[right].lower():
            return False
        else:
            left += 1
            right -= 1
    return True
```

## Squares in order
Level: basic
Function: sorted_squares(numbers: int[]) -> int[]

`numbers` is sorted from small to large and can hold negative values. Return the squares of all the numbers, also sorted from small to large. Try to do it without sorting again.

Cases:
[-4, -1, 0, 3, 10] => [0, 1, 9, 16, 100]
[1, 2, 3] => [1, 4, 9]
[-3, -2, -1] => [1, 4, 9]
[] => []
[-2, 2] => [4, 4]

Hint: Where can the largest square be in a sorted list?
Approach: The largest square is at one of the two ends. Compare both ends and fill the answer from the back. Time O(n).

```python
def sorted_squares(numbers):
    result = [0] * len(numbers)
    left, right = 0, len(numbers) - 1
    for i in range(len(numbers) - 1, -1, -1):
        if abs(numbers[left]) > abs(numbers[right]):
            result[i] = numbers[left] ** 2
            left += 1
        else:
            result[i] = numbers[right] ** 2
            right -= 1
    return result
```

## Widest water tank
Level: intermediate
Function: largest_tank(walls: int[]) -> int

`walls[i]` is the height of a thin wall at position `i`. Choose two walls to form a tank. The water level is the lower of the two walls, and the width is the distance between them. Return the largest amount of water, which is height times width.

Cases:
[1, 8, 6, 2, 5, 4, 8, 3, 7] => 49
[1, 1] => 1
[4, 3, 2, 1, 4] => 16
[2, 9, 9, 2] => 9
[5, 0] => 0

Hint: Start with the widest tank. What must change for a narrower one to hold more?
Approach: Start with one wall at each end and always move the lower wall inward. Keeping the lower wall can never help, because the width shrinks and that wall still limits the height. Time O(n).

```python
def largest_tank(walls):
    left, right = 0, len(walls) - 1
    best = 0
    while left < right:
        best = max(best, min(walls[left], walls[right]) * (right - left))
        if walls[left] < walls[right]:
            left += 1
        else:
            right -= 1
    return best
```

## Three numbers that sum to zero
Level: intermediate
Function: zero_triples(numbers: int[]) -> int[][]

Return every different group of three numbers from `numbers`, taken from three different positions, that adds up to 0. Write each group from small to large, order the groups from small to large, and do not repeat a group.

Cases:
[-1, 0, 1, 2, -1, -4] => [[-1, -1, 2], [-1, 0, 1]]
[0, 0, 0, 0] => [[0, 0, 0]]
[1, 2, 3] => []
[] => []
[-2, 0, 1, 1, 2] => [[-2, 0, 2], [-2, 1, 1]]
[3, -2, 1, 0, -1, 2, -3] => [[-3, 0, 3], [-3, 1, 2], [-2, -1, 3], [-2, 0, 2], [-1, 0, 1]]

Hint: Sort first. Then fix one number and look for a pair with a known sum.
Hint: Skip equal neighbours to avoid repeated groups.
Approach: Sort, fix each number in turn, and move two pointers through the rest to find the pair that completes it. Skip repeated values for all three. Time O(n^2).

```python
def zero_triples(numbers):
    numbers.sort()
    found = []
    for i, first in enumerate(numbers):
        if i and first == numbers[i - 1]:
            continue
        left, right = i + 1, len(numbers) - 1
        while left < right:
            total = first + numbers[left] + numbers[right]
            if total < 0:
                left += 1
            elif total > 0:
                right -= 1
            else:
                found.append([first, numbers[left], numbers[right]])
                left += 1
                while left < right and numbers[left] == numbers[left - 1]:
                    left += 1
    return found
```

## Rain between the walls
Level: advanced
Function: trapped_rain(heights: int[]) -> int

`heights` describes a row of columns, each one unit wide. After heavy rain, water stays between taller columns. Return how many units of water stay.

Cases:
[0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1] => 6
[4, 2, 0, 3, 2, 5] => 9
[1, 2, 3] => 0
[] => 0
[3, 0, 3] => 3
[5, 1, 2, 1, 4] => 8

Hint: The water above one column depends on the tallest column on each side.
Hint: If the left maximum is lower than the right maximum, the left side alone decides the water there.
Approach: Keep the tallest column seen from the left and from the right. Move the pointer on the lower side, because that side sets the water level. Time O(n), no extra memory.

```python
def trapped_rain(heights):
    left, right = 0, len(heights) - 1
    left_max = right_max = water = 0
    while left <= right:
        if left_max <= right_max:
            left_max = max(left_max, heights[left])
            water += left_max - heights[left]
            left += 1
        else:
            right_max = max(right_max, heights[right])
            water += right_max - heights[right]
            right -= 1
    return water
```
