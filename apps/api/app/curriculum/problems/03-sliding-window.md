---
title: Sliding window
summary: Keep a moving range up to date instead of starting again each time.
---

## Best day to buy
Level: basic
Function: best_profit(prices: int[]) -> int

`prices[i]` is the price of an item on day `i`. Buy on one day and sell on a later day. Return the largest profit, or 0 if no sale makes a profit.

Cases:
[7, 1, 5, 3, 6, 4] => 5
[7, 6, 4, 3, 1] => 0
[2, 4, 1] => 2
[5] => 0
[3, 3, 3] => 0
[2, 9, 1, 7] => 7

Hint: For each selling day, which buying day is best?
Approach: Keep the lowest price so far. For each day, compare the profit of selling today with the best profit so far. Time O(n).

```python
def best_profit(prices):
    lowest = prices[0]
    best = 0
    for price in prices:
        lowest = min(lowest, price)
        best = max(best, price - lowest)
    return best
```

## Best total of k in a row
Level: basic
Function: best_window(numbers: int[], k: int) -> int

Return the largest sum of `k` neighbouring numbers. `k` is at least 1 and not more than the length of the list.

Cases:
[2, 1, 5, 1, 3, 2], 3 => 9
[4, -1, 2], 1 => 4
[-3, -2, -5], 2 => -5
[1, 2, 3, 4], 4 => 10
[10, 0, 0, 10, 1], 2 => 11

Hint: When the window moves one step, only two numbers change.
Approach: Sum the first k numbers, then add the number that enters and subtract the one that leaves. Time O(n) instead of O(n * k).

```python
def best_window(numbers, k):
    total = best = sum(numbers[:k])
    for i in range(k, len(numbers)):
        total += numbers[i] - numbers[i - k]
        best = max(best, total)
    return best
```

## Longest stretch without repeats
Level: intermediate
Function: longest_unique(text: string) -> int

Return the length of the longest run of neighbouring characters in `text` in which no character appears twice.

Cases:
"abcabcbb" => 3
"bbbbb" => 1
"pwwkew" => 3
"" => 0
"abba" => 2
"dvdf" => 3

Hint: Grow the window to the right. When a character repeats, how far must the left side move?
Hint: Never move the left side backwards.
Approach: Remember where each character was last seen. When it is inside the window, move the left side just past that place. Time O(n).

```python
def longest_unique(text):
    last = {}
    left = best = 0
    for right, letter in enumerate(text):
        if last.get(letter, -1) >= left:
            left = last[letter] + 1
        last[letter] = right
        best = max(best, right - left + 1)
    return best
```

## Shortest run that reaches a sum
Level: intermediate
Function: shortest_run(numbers: int[], target: int) -> int

All numbers are positive. Return the length of the shortest run of neighbouring numbers whose sum is at least `target`, or 0 if there is none.

Cases:
[2, 3, 1, 2, 4, 3], 7 => 2
[1, 4, 4], 4 => 1
[1, 1, 1], 11 => 0
[1, 2, 3, 4, 5], 15 => 5
[5, 1, 3, 5, 10, 7, 4, 9, 2, 8], 15 => 2

Hint: Once a window is large enough, try to shrink it from the left.
Approach: Add numbers on the right. While the sum is large enough, record the length and drop the leftmost number. Each number enters and leaves once, so the time is O(n). It relies on all numbers being positive.

```python
def shortest_run(numbers, target):
    left = total = 0
    best = len(numbers) + 1
    for right, number in enumerate(numbers):
        total += number
        while total >= target:
            best = min(best, right - left + 1)
            total -= numbers[left]
            left += 1
    return best if best <= len(numbers) else 0
```

## Smallest window with all letters
Level: advanced
Function: smallest_window(text: string, needed: string) -> string

Return the shortest run of neighbouring characters in `text` that contains every letter of `needed`, counting repeats. If two runs have the same length, return the first one. If there is none, return an empty string.

Cases:
"ADOBECODEBANC", "ABC" => "BANC"
"a", "a" => "a"
"a", "aa" => ""
"aabbcc", "abc" => "abbc"
"xyyzyzyx", "xyz" => "zyx"

Hint: Track how many required letters are still missing, so you know at once when a window is good.
Hint: When the window is good, shrink it from the left until it stops being good.
Approach: Count the required letters. Grow the window until nothing is missing, then shrink it and record the best range. Both ends only move forward, so the time is O(n).

```python
def smallest_window(text, needed):
    missing = {}
    for letter in needed:
        missing[letter] = missing.get(letter, 0) + 1
    left, left_to_find, best = 0, len(needed), ""
    for right, letter in enumerate(text):
        if missing.get(letter, 0) > 0:
            left_to_find -= 1
        missing[letter] = missing.get(letter, 0) - 1
        while left_to_find == 0:
            if not best or right - left + 1 < len(best):
                best = text[left : right + 1]
            missing[text[left]] += 1
            if missing[text[left]] > 0:
                left_to_find += 1
            left += 1
    return best
```
