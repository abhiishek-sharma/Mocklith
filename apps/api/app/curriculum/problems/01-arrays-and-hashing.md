---
title: Arrays and hashing
summary: Trade a little memory for speed with sets, maps and running totals.
---

## Pair with a target sum
Level: basic
Function: pair_with_sum(numbers: int[], target: int) -> int[]

Find two different positions in `numbers` whose values add up to `target`. Return the two positions, smaller one first. Exactly one such pair exists.

Cases:
[2, 7, 11, 15], 9 => [0, 1]
[3, 2, 4], 6 => [1, 2]
[3, 3], 6 => [0, 1]
[-4, 10, 6, -2], 8 => [1, 3]
[0, 5, 8, 0], 0 => [0, 3]
[1, 9, 4, 20, 13], 33 => [3, 4]

Hint: For each number you know exactly which other number you need.
Hint: Remember the numbers you have already seen, and where, in a map.
Approach: Walk once through the list. For each number, look up target minus that number in a map from value to position, then store the current number. Time O(n), extra memory O(n).

```python
def pair_with_sum(numbers, target):
    seen = {}
    for index, number in enumerate(numbers):
        if target - number in seen:
            return [seen[target - number], index]
        seen[number] = index
```

## Spot a repeated number
Level: basic
Function: has_repeat(numbers: int[]) -> bool

Return true if any value appears more than once in `numbers`, and false if all values are different.

Cases:
[4, 1, 9, 4] => true
[4, 1, 9] => false
[] => false
[7] => false
[-1, 1, -1] => true
[10, 20, 30, 40, 50, 60, 10] => true

Hint: Comparing every pair works, but it is slow. What lets you ask "have I seen this?" quickly?
Approach: Add each number to a set and stop when it is already there. Time O(n), extra memory O(n). Sorting first also works in O(n log n) with less extra memory.

```python
def has_repeat(numbers):
    return len(set(numbers)) != len(numbers)
```

## Same letters
Level: basic
Function: same_letters(first: string, second: string) -> bool

Two words match if one can be made by rearranging every letter of the other. Return true if `first` and `second` match. Both hold lowercase letters only.

Cases:
"listen", "silent" => true
"hello", "world" => false
"aab", "abb" => false
"a", "aa" => false
"triangle", "integral" => true
"rat", "car" => false

Hint: The order of letters does not matter, so what does?
Approach: Count each letter in both words and compare the counts. Time O(n), and the memory is fixed because there are only 26 letters.

```python
def same_letters(first, second):
    counts = [0] * 26
    for letter in first:
        counts[ord(letter) - ord("a")] += 1
    for letter in second:
        counts[ord(letter) - ord("a")] -= 1
    return not any(counts)
```

## Product of all the others
Level: intermediate
Function: product_of_others(numbers: int[]) -> int[]

Return a list where position `i` holds the product of every number except `numbers[i]`. Do not use division. The list has at least two numbers, and every product fits in a normal integer.

Cases:
[1, 2, 3, 4] => [24, 12, 8, 6]
[5, 2] => [2, 5]
[0, 4, 5] => [20, 0, 0]
[0, 0, 3] => [0, 0, 0]
[-1, 2, -3] => [-6, 3, -2]
[1, 1, 1, 1] => [1, 1, 1, 1]

Hint: The answer for a position is everything on its left times everything on its right.
Hint: Build the left products in one pass, then multiply by the right products in a second pass from the end.
Approach: One pass stores the product of everything before each position. A second pass from the right multiplies in the product of everything after it. Time O(n), with no extra memory besides the answer.

```python
def product_of_others(numbers):
    result = [1] * len(numbers)
    left = 1
    for i, number in enumerate(numbers):
        result[i] = left
        left *= number
    right = 1
    for i in range(len(numbers) - 1, -1, -1):
        result[i] *= right
        right *= numbers[i]
    return result
```

## Count subarrays with a sum
Level: intermediate
Function: count_subarrays(numbers: int[], target: int) -> int

A subarray is a run of neighbouring numbers. Count how many non-empty subarrays add up to `target`. Numbers can be negative.

Cases:
[1, 1, 1], 2 => 2
[1, 2, 3], 3 => 2
[1, -1, 0], 0 => 3
[5], 5 => 1
[5], 4 => 0
[3, 4, 7, 2, -3, 1, 4, 2], 7 => 4

Hint: The sum of a run equals one running total minus an earlier running total.
Hint: For each running total, how many earlier totals equal it minus the target?
Approach: Keep a running total and a map that counts how often each total appeared, starting with total 0 seen once. At each step add the count of (total - target). Time O(n), extra memory O(n). A sliding window does not work here because numbers can be negative.

```python
def count_subarrays(numbers, target):
    seen = {0: 1}
    total = found = 0
    for number in numbers:
        total += number
        found += seen.get(total - target, 0)
        seen[total] = seen.get(total, 0) + 1
    return found
```

## Longest run of consecutive values
Level: advanced
Function: longest_run(numbers: int[]) -> int

Return the length of the longest set of consecutive values, such as 4, 5, 6, that all appear somewhere in `numbers`. They can be in any order in the list. Aim for O(n) time.

Cases:
[100, 4, 200, 1, 3, 2] => 4
[0, 3, 7, 2, 5, 8, 4, 6, 0, 1] => 9
[] => 0
[5, 5, 5] => 1
[-2, -1, 0, 10] => 3
[9, 7, 5] => 1

Hint: Sorting solves it in O(n log n). To do better, ask from which numbers a run can start.
Hint: A run starts at x only when x - 1 is missing.
Approach: Put the numbers in a set. For each x without x - 1 in the set, count upward while the next value exists. Each number is counted in one run only, so the time is O(n).

```python
def longest_run(numbers):
    values = set(numbers)
    best = 0
    for value in values:
        if value - 1 not in values:
            end = value
            while end + 1 in values:
                end += 1
            best = max(best, end - value + 1)
    return best
```
