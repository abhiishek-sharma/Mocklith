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

## Water used between two days
Level: basic
Function: usage_totals(liters: int[], periods: int[][]) -> int[]

`liters[i]` is the water a house used on day `i`, counted from 0. Each period is a pair of a first and a last day, both included. Return the total for each period, in the order given. There can be many periods, so do not add up the same days again for each one.

Cases:
[4, 6, 1, 9], [[0, 1], [1, 3]] => [10, 16]
[5, 5, 5], [[2, 2], [0, 2]] => [5, 15]
[8], [[0, 0]] => [8]
[3, 0, 0, 7], [] => []
[0, 0, 0], [[0, 2], [1, 1]] => [0, 0]
[2, -1, 4, -6, 3], [[0, 4], [1, 3], [3, 3]] => [2, -3, -6]
[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60], [[0, 20], [0, 21], [0, 22], [0, 23], [0, 24], [0, 25], [0, 26], [0, 27], [0, 28], [0, 29], [0, 30], [0, 31], [0, 32], [0, 33], [0, 34], [0, 35], [0, 36], [0, 37], [0, 38], [0, 39], [0, 40], [0, 41], [0, 42], [0, 43], [0, 44], [0, 45], [0, 46], [0, 47], [0, 48], [0, 49], [0, 50], [0, 51], [0, 52], [0, 53], [0, 54], [0, 55], [0, 56], [0, 57], [0, 58], [0, 59]] => [231, 253, 276, 300, 325, 351, 378, 406, 435, 465, 496, 528, 561, 595, 630, 666, 703, 741, 780, 820, 861, 903, 946, 990, 1035, 1081, 1128, 1176, 1225, 1275, 1326, 1378, 1431, 1485, 1540, 1596, 1653, 1711, 1770, 1830]

Hint: What would you write down so that one subtraction gives the total of a period?
Hint: Store the total of all days before each day.
Approach: Build running totals where entry i is the sum of the first i days. A period from a to b is then totals[b + 1] minus totals[a]. Building costs O(n) and each period O(1). The usual mistake is being off by one, and the extra 0 at the front avoids it.

```python
def usage_totals(liters, periods):
    totals = [0]
    for amount in liters:
        totals.append(totals[-1] + amount)
    return [totals[last + 1] - totals[first] for first, last in periods]
```

## What both boxes hold
Level: basic
Function: shared_items(first: int[], second: int[]) -> int[]

Two boxes hold numbered parts. Return the parts that both boxes hold, sorted from small to large. If a part is in the first box `a` times and in the second box `b` times, it appears in the answer as often as the smaller of `a` and `b`.

Cases:
[3, 8, 3, 5], [3, 3, 9, 5] => [3, 3, 5]
[1, 2], [4, 6] => []
[], [1, 1] => []
[7, 7, 7], [7] => [7]
[-2, 0, -2, 4], [4, -2, 0, 0] => [-2, 0, 4]
[0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32, 34, 36, 38, 40, 42, 44, 46, 48, 50, 52, 54, 56, 58], [0, 3, 6, 9, 12, 15, 18, 21, 24, 27, 30, 33, 36, 39, 42, 45, 48, 51, 54, 57] => [0, 6, 12, 18, 24, 30, 36, 42, 48, 54]
[3, 9, 8, 2, 5, 9, 7, 9, 1, 9, 0, 7, 4, 8, 3, 3, 7, 8, 8, 7, 6, 2, 3, 2, 8, 6, 0, 1, 2, 9, 0, 4, 0, 4, 7, 9, 6, 6, 6, 9], [8, 9, 6, 11, 12, 7, 6, 6, 5, 11, 13, 9, 5, 8, 13, 13, 10, 9, 7, 6, 9, 8, 5, 9, 9, 8, 7, 9, 9, 10] => [5, 6, 6, 6, 6, 7, 7, 7, 8, 8, 8, 8, 9, 9, 9, 9, 9, 9, 9]

Hint: A set tells you which parts are shared. What else do you need to know about each part?
Approach: Count the parts of the first box in a map. Go through the second box and take a part only while its count is above zero, lowering the count each time. That is O(n + m), plus the sorting of the answer. A plain set is not enough because it forgets how often a part appears.

```python
def shared_items(first, second):
    left = {}
    for part in first:
        left[part] = left.get(part, 0) + 1
    shared = []
    for part in second:
        if left.get(part, 0) > 0:
            left[part] -= 1
            shared.append(part)
    return sorted(shared)
```

## The vote with a clear winner
Level: basic
Function: clear_winner(votes: int[]) -> int

Each vote is the number of a candidate, and candidate numbers are zero or more. A candidate wins only with more than half of all votes. Return the winner's number, or -1 if nobody wins. Try to use only a few variables.

Cases:
[4, 2, 4, 4] => 4
[1, 2, 1, 2] => -1
[6] => 6
[] => -1
[5, 5, 1, 1, 5] => 5
[9, 1, 9, 2, 9, 3, 9, 4, 9] => 9
[7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2] => 7
[7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2] => -1

Hint: A map of counts works. To save the memory, let two votes for different candidates cancel each other.
Hint: Whoever is left after the cancelling still needs to be checked.
Approach: Keep one candidate and a lead. The same number raises the lead, another number lowers it, and at zero the next vote takes over. A true winner always survives, because the others are too few to cancel all its votes. A second pass counts the survivor, since someone survives even when nobody has a majority. Time O(n), memory O(1).

```python
def clear_winner(votes):
    candidate, lead = -1, 0
    for vote in votes:
        if lead == 0:
            candidate = vote
        lead += 1 if vote == candidate else -1
    return candidate if votes.count(candidate) * 2 > len(votes) else -1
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

## Sort the letter tiles into bags
Level: intermediate
Function: tile_bags(words: string[]) -> int[][]

Two words belong in the same bag if they use exactly the same letters, each the same number of times. Return the bags as lists of positions in `words`. Positions inside a bag go from small to large, and the bags are ordered by their first position. Words hold lowercase letters only.

Cases:
["stop", "arc", "pots", "car", "sun"] => [[0, 2], [1, 3], [4]]
["on", "no", "on"] => [[0, 1, 2]]
[] => []
["a"] => [[0]]
["aab", "abb", "bba", "aba"] => [[0, 3], [1, 2]]
["ab", "abc", "ba", "cab", "b"] => [[0, 2], [1, 3], [4]]
["mnop", "mnpo", "monp", "mopn", "mpno", "mpon", "nmop", "nmpo", "nomp", "nopm", "npmo", "npom", "omnp", "ompn", "onmp", "onpm", "opmn", "opnm", "pmno", "pmon", "pnmo", "pnom", "pomn", "ponm", "mnoo"] => [[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23], [24]]

Hint: Find a key that is equal for two words exactly when they belong together.
Approach: Use the sorted letters of a word as the key of a map, and add the word's position to the list under that key. Maps that keep insertion order give the bags in the right order. Time O(n * k log k) for words of length k. A tuple of 26 counts as the key makes it O(n * k). Comparing every word with every other word would be O(n^2).

```python
def tile_bags(words):
    bags = {}
    for position, word in enumerate(words):
        key = "".join(sorted(word))
        bags.setdefault(key, []).append(position)
    return list(bags.values())
```

## Longest stretch with equal wins and losses
Level: intermediate
Function: longest_even_stretch(games: int[]) -> int

`games` holds a 1 for each win and a 0 for each loss, in order. Return the length of the longest run of neighbouring games with as many wins as losses, or 0 if there is none.

Cases:
[1, 1, 0, 1, 0, 0, 0] => 6
[0, 0, 1] => 2
[] => 0
[1] => 0
[1, 1, 1, 1] => 0
[0, 1, 0, 1, 0, 1] => 6
[0, 0, 0, 1, 1, 0, 1, 0, 0, 0] => 6
[1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1] => 50

Hint: Count a win as +1 and a loss as -1. What does a balanced run add up to?
Hint: When does the running total have the same value at two different moments?
Approach: Keep a running total with +1 for a win and -1 for a loss. If the total is the same at two moments, the games between them are balanced. Store only the first moment of each total, because that gives the longest run. Start with total 0 at moment 0, or runs from the very beginning are missed. Time and memory O(n).

```python
def longest_even_stretch(games):
    first_seen = {0: 0}
    total = best = 0
    for played, game in enumerate(games, 1):
        total += 1 if game else -1
        if total in first_seen:
            best = max(best, played - first_seen[total])
        else:
            first_seen[total] = played
    return best
```

## Runs that fill whole crates
Level: intermediate
Function: full_crate_runs(harvest: int[], size: int) -> int

`harvest[i]` is the change in the number of apples on day `i`, and it can be negative. A crate holds `size` apples. Count the runs of one or more neighbouring days whose total is a multiple of `size`. A total of 0 counts too.

Cases:
[3, 1, 2, 6], 3 => 6
[5, 5], 10 => 1
[1], 2 => 0
[-1, 2, 9], 5 => 1
[0, 0, 0], 7 => 6
[-3, 5, -2, 4, -4, 8, 1], 4 => 11
[1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], 2 => 900
[5, 8, 5, 5, 7, 9, -3, -4, 7, 6, -4, -6, 5, 0, -5, -7, 8, -8, 3, 5, -4, -9, 7, -7, -8, -8, -3, -2, -9, 5, 1, 5, 9, -3, 7, -2, 0, 6, -9, -7, 5, -1, 4, 8, -7, -1, 1, -2, 7, 0], 6 => 201

Hint: Two running totals with the same remainder have something in common. What is it?
Hint: Check what your language returns for the remainder of a negative number.
Approach: The run between two running totals is a multiple of the size exactly when both totals leave the same remainder. So count how often each remainder was seen, starting with remainder 0 once, and add that count at each step. Time O(n), memory O(size). In many languages the remainder of a negative number is negative, so add the size before you use it.

```python
def full_crate_runs(harvest, size):
    seen = [0] * size
    seen[0] = 1
    total = runs = 0
    for change in harvest:
        total = (total + change) % size
        runs += seen[total]
        seen[total] += 1
    return runs
```

## Lights along a street
Level: intermediate
Function: street_light(houses: int, lamps: int[][]) -> int[]

The houses on a street are numbered from 0 to `houses - 1`. Each lamp `a b power` adds `power` units of light to every house from `a` to `b`, both included. Return the light each house gets. There can be many wide lamps, so do not visit every house for every lamp.

Cases:
5, [[1, 3, 10], [2, 4, 5]] => [0, 10, 15, 15, 5]
3, [[0, 2, 4]] => [4, 4, 4]
1, [] => [0]
4, [[3, 3, 2], [0, 0, 1]] => [1, 0, 0, 2]
6, [[0, 5, 7], [0, 5, -7], [2, 3, 1]] => [0, 0, 1, 1, 0, 0]
40, [[0, 39, 1], [1, 38, 1], [2, 37, 1], [3, 36, 1], [4, 35, 1], [5, 34, 1], [6, 33, 1], [7, 32, 1], [8, 31, 1], [9, 30, 1], [10, 29, 1], [11, 28, 1], [12, 27, 1], [13, 26, 1], [14, 25, 1], [15, 24, 1], [16, 23, 1], [17, 22, 1], [18, 21, 1], [19, 20, 1]] => [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 20, 19, 18, 17, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]
30, [[0, 29, 1000], [0, 29, 1000], [0, 29, 1000], [0, 29, 1000], [0, 29, 1000], [0, 29, 1000], [0, 29, 1000], [0, 29, 1000], [0, 29, 1000], [0, 29, 1000], [0, 29, 1000], [0, 29, 1000], [0, 29, 1000], [0, 29, 1000], [0, 29, 1000], [0, 29, 1000], [0, 29, 1000], [0, 29, 1000], [0, 29, 1000], [0, 29, 1000], [0, 29, 1000], [0, 29, 1000], [0, 29, 1000], [0, 29, 1000], [0, 29, 1000], [0, 29, 1000], [0, 29, 1000], [0, 29, 1000], [0, 29, 1000], [0, 29, 1000], [0, 29, 1000], [0, 29, 1000], [0, 29, 1000], [0, 29, 1000], [0, 29, 1000], [0, 29, 1000], [0, 29, 1000], [0, 29, 1000], [0, 29, 1000], [0, 29, 1000], [0, 14, 5]] => [40005, 40005, 40005, 40005, 40005, 40005, 40005, 40005, 40005, 40005, 40005, 40005, 40005, 40005, 40005, 40000, 40000, 40000, 40000, 40000, 40000, 40000, 40000, 40000, 40000, 40000, 40000, 40000, 40000, 40000]

Hint: For one lamp, at which two houses does the amount of light change?
Hint: If you know the change at each house, a running total gives the light.
Approach: Write down only the changes: add the power at house a and subtract it at house b + 1. A running total over the changes gives the light of every house. Time O(houses + lamps) instead of O(houses * lamps). Keep one extra slot at the end, because b + 1 can lie just outside the street.

```python
def street_light(houses, lamps):
    change = [0] * (houses + 1)
    for first, last, power in lamps:
        change[first] += power
        change[last + 1] -= power
    light, total = [], 0
    for house in range(houses):
        total += change[house]
        light.append(total)
    return light
```

## The next order of the digits
Level: intermediate
Function: next_arrangement(digits: int[]) -> int[]

Imagine all different orders of `digits` written down and sorted, comparing the first number, then the second, and so on. Return the order that comes right after `digits`. If `digits` is the last one, return the first one, which is sorted from small to large.

Cases:
[2, 4, 1] => [4, 1, 2]
[1, 2, 3, 5] => [1, 2, 5, 3]
[9, 6, 6, 1] => [1, 6, 6, 9]
[5] => [5]
[2, 2, 2] => [2, 2, 2]
[2, 6, 9, 3, 8, 7, 5, 4, 1] => [2, 6, 9, 4, 1, 3, 5, 7, 8]
[0, 3, 3, 0] => [3, 0, 0, 3]
[7, 1, 25, 24, 23, 22, 21, 20, 19, 18, 17, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2] => [7, 2, 1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25]

Hint: Which part at the end is already as large as it can be?
Hint: Change the place just before that part, and by as little as possible.
Approach: From the right, find the first number that is smaller than its right neighbour. Everything after it falls, so it is already the last order of that part. Swap the number with the smallest larger one on its right, which is the last larger one there, then reverse the rest to make it as small as possible. If no such number exists, reversing everything gives the first order. Time O(n), memory O(1). Listing all orders would take n! steps.

```python
def next_arrangement(digits):
    pivot = len(digits) - 2
    while pivot >= 0 and digits[pivot] >= digits[pivot + 1]:
        pivot -= 1
    if pivot >= 0:
        other = len(digits) - 1
        while digits[other] <= digits[pivot]:
            other -= 1
        digits[pivot], digits[other] = digits[other], digits[pivot]
    left, right = pivot + 1, len(digits) - 1
    while left < right:
        digits[left], digits[right] = digits[right], digits[left]
        left, right = left + 1, right - 1
    return digits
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

## The smallest free locker
Level: advanced
Function: free_locker(taken: int[]) -> int

Lockers are numbered 1, 2, 3 and so on without end. `taken` lists numbers that are in use, in any order, with repeats and with wrong entries such as 0 or negative numbers. Return the smallest locker number that is not in the list. Aim for O(n) time and no extra list.

Cases:
[2, 1, 5] => 3
[3, 4] => 1
[] => 1
[0, -5, 1, 1, 2] => 3
[4, 3, 2, 1] => 5
[1000000000, 2, 1, 3, -8] => 4
[40, 39, 38, 37, 36, 35, 34, 33, 32, 31, 30, 29, 28, 27, 26, 25, 24, 23, 22, 21, 20, 19, 18, 17, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1] => 41
[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 7, 7] => 20

Hint: With n entries, how large can the answer be at most?
Hint: The list itself can work as the notebook. Where would number 3 belong?
Approach: The answer lies between 1 and n + 1. Swap each number v from 1 to n to position v - 1 until the place holds its own number or a repeat. Then the first place with a wrong number gives the answer. Every swap puts one number in its final place, so the time is O(n). Without the check for repeats, two equal numbers would swap forever. A set is simpler but needs O(n) memory.

```python
def free_locker(taken):
    size = len(taken)
    for place in range(size):
        while 1 <= taken[place] <= size and taken[taken[place] - 1] != taken[place]:
            home = taken[place] - 1
            taken[place], taken[home] = taken[home], taken[place]
    for place, number in enumerate(taken):
        if number != place + 1:
            return place + 1
    return size + 1
```

## How far from sorted
Level: advanced
Function: wrong_pairs(scores: int[]) -> int

Two scores form a wrong pair if the earlier one is larger than the later one. They do not have to be neighbours. Return the number of wrong pairs in `scores`. Aim for better than O(n^2).

Cases:
[3, 1, 2] => 2
[1, 2, 2, 5] => 0
[] => 0
[2, 2, 1, 1] => 4
[5, 4, 3, 2, 1] => 10
[-1, -5, 0, -5, 3, -2] => 6
[70, 69, 68, 67, 66, 65, 64, 63, 62, 61, 60, 59, 58, 57, 56, 55, 54, 53, 52, 51, 50, 49, 48, 47, 46, 45, 44, 43, 42, 41, 40, 39, 38, 37, 36, 35, 34, 33, 32, 31, 30, 29, 28, 27, 26, 25, 24, 23, 22, 21, 20, 19, 18, 17, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1] => 2415
[60, -34, 90, -8, 77, 90, 67, 36, -92, 20, 99, -36, 67, -86, -59, -71, -4, 21, -36, -2, 40, -73, 47, -36, -96, 88, -44, 5, -28, -53, 97, 0, -59, 96, -81, -64, 59, 59, 14, -67, -66, -99, -98, -46, 99, -44, -57, -57, -25, -19, -49, 39, 74, 61, -47, -53, 77, -49, -1, -23, -94, -7, 7, -57, -62, -32, -83, -15, -22, 55] => 1354

Hint: Sort the list with a merge sort and watch when a number from the right half goes first.
Hint: At that moment, how many numbers of the left half are larger?
Approach: Merge sort counts for free. While joining two sorted halves, each time a number from the right half is taken first, it is smaller than everything still waiting in the left half, so add that many pairs. Equal numbers must come from the left half first, or they would be counted by mistake. Time O(n log n), memory O(n).

```python
def wrong_pairs(scores):
    def sort(part):
        if len(part) < 2:
            return part, 0
        middle = len(part) // 2
        left, left_pairs = sort(part[:middle])
        right, right_pairs = sort(part[middle:])
        joined, pairs, i = [], left_pairs + right_pairs, 0
        for number in right:
            while i < len(left) and left[i] <= number:
                joined.append(left[i])
                i += 1
            pairs += len(left) - i
            joined.append(number)
        return joined + left[i:], pairs

    return sort(scores)[1]
```
