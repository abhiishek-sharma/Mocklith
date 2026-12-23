---
title: Dynamic programming
summary: Solve small versions once, save them and build the full answer.
---

## Ways to climb the stairs
Level: basic
Function: ways_to_climb(steps: int) -> int

You climb 1 or 2 steps at a time. Return the number of different ways to reach the top of a stair with `steps` steps.

Cases:
2 => 2
3 => 3
1 => 1
5 => 8
30 => 1346269

Hint: Your last move was 1 step or 2 steps. Where were you before it?
Approach: The ways to reach step n are the ways to reach n - 1 plus the ways to reach n - 2. Keep only the last two values. Time O(n), no extra memory. Plain recursion would repeat the same work again and again.

```python
def ways_to_climb(steps):
    before, now = 1, 1
    for _ in range(steps - 1):
        before, now = now, before + now
    return now
```

## Largest sum of a run
Level: basic
Function: largest_sum(numbers: int[]) -> int

Return the largest sum of any run of one or more neighbouring numbers. The list is not empty and can hold negative numbers.

Cases:
[-2, 1, -3, 4, -1, 2, 1, -5, 4] => 6
[1] => 1
[5, 4, -1, 7, 8] => 23
[-3, -1, -2] => -1
[2, -5, 3] => 3

Hint: For the best run that ends here, either continue the earlier run or start again.
Approach: Keep the best sum that ends at the current number. A sum below zero never helps the next number, so start again then. Time O(n).

```python
def largest_sum(numbers):
    here = best = numbers[0]
    for number in numbers[1:]:
        here = max(number, here + number)
        best = max(best, here)
    return best
```

## Best picks with no neighbours
Level: intermediate
Function: best_picks(values: int[]) -> int

Choose items so that no two of them are next to each other, and return the largest total value. All values are zero or more.

Cases:
[1, 2, 3, 1] => 4
[2, 7, 9, 3, 1] => 12
[5] => 5
[] => 0
[2, 1, 1, 2] => 4

Hint: For the last item, you either take it or leave it.
Approach: The best total up to an item is the larger of: the best without it, or its value plus the best up to two places before. Keep two values. Time O(n).

```python
def best_picks(values):
    before, now = 0, 0
    for value in values:
        before, now = now, max(now, before + value)
    return now
```

## Fewest coins
Level: intermediate
Function: fewest_coins(coins: int[], amount: int) -> int

You have as many coins of each kind as you like. Return the smallest number of coins that adds up to exactly `amount`, or -1 if it cannot be done.

Cases:
[1, 2, 5], 11 => 3
[2], 3 => -1
[1], 0 => 0
[1, 3, 4], 6 => 2
[5, 10], 100 => 10

Hint: Taking the largest coin first fails for coins 1, 3, 4 and amount 6. Why?
Hint: If you know the best answer for all smaller amounts, how do you get this one?
Approach: Build a table of the fewest coins for each amount from 0 up. For each amount, try every coin as the last one. Time O(amount * coins), memory O(amount).

```python
def fewest_coins(coins, amount):
    fewest = [0] + [amount + 1] * amount
    for total in range(1, amount + 1):
        for coin in coins:
            if coin <= total:
                fewest[total] = min(fewest[total], fewest[total - coin] + 1)
    return fewest[amount] if fewest[amount] <= amount else -1
```

## Longest rising sequence
Level: intermediate
Function: longest_rising(numbers: int[]) -> int

Remove any numbers you like without changing the order of the rest. Return the length of the longest result in which each number is larger than the one before it.

Cases:
[10, 9, 2, 5, 3, 7, 101, 18] => 4
[0, 1, 0, 3, 2, 3] => 4
[7, 7, 7] => 1
[] => 0
[1, 2, 3, 4] => 4

Hint: For each number, find the best sequence that ends there. That gives O(n^2).
Hint: For O(n log n), remember the smallest possible last number for each length.
Approach: Keep a list where position i holds the smallest last number of a rising sequence of length i + 1. For each number, replace the first entry that is not smaller, found with binary search. The list's length is the answer. Time O(n log n).

```python
from bisect import bisect_left


def longest_rising(numbers):
    tails = []
    for number in numbers:
        place = bisect_left(tails, number)
        tails[place : place + 1] = [number]
    return len(tails)
```

## Fewest edits between two words
Level: advanced
Function: fewest_edits(first: string, second: string) -> int

One edit adds a letter, removes a letter or replaces a letter. Return the smallest number of edits that turns `first` into `second`.

Cases:
"horse", "ros" => 3
"intention", "execution" => 5
"", "abc" => 3
"same", "same" => 0
"a", "" => 1

Hint: Compare the last letters. What are the choices when they differ?
Hint: The answer depends on shorter starts of both words.
Approach: Let the table hold the fewest edits between the first i letters and the first j letters. Equal last letters cost nothing extra. Otherwise take 1 plus the best of add, remove and replace. Time O(n * m), and one row of memory is enough.

```python
def fewest_edits(first, second):
    row = list(range(len(second) + 1))
    for i, letter in enumerate(first, 1):
        diagonal, row[0] = row[0], i
        for j, other in enumerate(second, 1):
            best = diagonal if letter == other else 1 + min(diagonal, row[j], row[j - 1])
            diagonal, row[j] = row[j], best
    return row[-1]
```

## Split into equal halves
Level: advanced
Function: can_split(numbers: int[]) -> bool

All numbers are positive. Return true if you can put them into two groups with the same sum.

Cases:
[1, 5, 11, 5] => true
[1, 2, 3, 5] => false
[2, 2] => true
[3] => false
[3, 3, 3, 4, 5] => true

Hint: What must each group add up to? When is that impossible at once?
Hint: Which sums can you reach with the numbers so far?
Approach: If the total is odd, the answer is false. Otherwise track which sums can be reached, and check half of the total. Each number adds new sums to the old ones. Time O(n * half).

```python
def can_split(numbers):
    half, odd = divmod(sum(numbers), 2)
    if odd:
        return False
    reached = {0}
    for number in numbers:
        reached |= {total + number for total in reached if total + number <= half}
    return half in reached
```
