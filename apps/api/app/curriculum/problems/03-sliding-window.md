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

## Weeks with enough steps
Level: basic
Function: good_periods(steps: int[], days: int, goal: int) -> int

`steps[i]` is the number of steps walked on day `i`. A period is any run of exactly `days` neighbouring days. Return how many periods have an average of at least `goal` steps per day. If the list is shorter than `days`, return 0. `days` is at least 1.

Cases:
[4, 8, 6, 2], 2, 6 => 2
[5, 5, 5], 3, 6 => 0
[], 1, 0 => 0
[9], 2, 1 => 0
[7], 1, 7 => 1
[1, 2, 2], 2, 2 => 1
[-3, 3, -3, 3], 2, 0 => 3
[12, 10, 7, 5, 12, 18, 9, 17, 8, 12, 18, 0, 7, 0, 14, 4, 4, 10, 5, 8, 20, 19, 18, 1, 3, 18, 1, 13, 9, 6, 2, 11, 15, 4, 17, 0, 3, 3, 4, 5, 1, 8, 10, 7, 19, 0, 19, 18, 5, 13, 1, 9, 12, 4, 3, 2, 13, 0, 15, 12], 9, 10 => 14

Hint: Do you need to divide at all?
Hint: Two neighbouring periods share almost all of their days.
Approach: The average is at least the goal exactly when the sum is at least goal times days, so compare sums and avoid rounding. Slide the window by adding the new day and subtracting the day that leaves. Time O(n), memory O(1). Whole number division would wrongly round an average of 5.9 down to 5.

```python
def good_periods(steps, days, goal):
    total = sum(steps[:days])
    needed = goal * days
    good = 0
    for last in range(days - 1, len(steps)):
        if last >= days:
            total += steps[last] - steps[last - days]
        good += total >= needed
    return good
```

## The same song again too soon
Level: basic
Function: replayed_soon(songs: int[], gap: int) -> bool

`songs` lists the numbers of the songs played on a radio show, in order. Return true if the same song appears at two different positions that are at most `gap` apart. `gap` is zero or more.

Cases:
[4, 9, 2, 4], 3 => true
[4, 9, 2, 4], 2 => false
[], 5 => false
[1, 1], 0 => false
[1, 2, 3, 1, 2, 2], 1 => true
[6, 5, 6, 5], 100 => true
[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49], 49 => false
[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49], 50 => true

Hint: Which earlier positions matter for the current song?
Approach: Keep the last position of each song in a map. When a song comes again, its last position is the closest one, so compare only with that. A set with the last `gap` songs works too and needs less memory. Time O(n). Checking every pair of positions within the gap would cost O(n * gap).

```python
def replayed_soon(songs, gap):
    last_played = {}
    for position, song in enumerate(songs):
        if song in last_played and position - last_played[song] <= gap:
            return True
        last_played[song] = position
    return False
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

## Longest streak with a few repairs
Level: intermediate
Function: longest_repaired_streak(days: int[], repairs: int) -> int

`days` holds a 1 for each day you studied and a 0 for each day you missed. You may turn at most `repairs` missed days into studied days. Return the length of the longest run of studied days you can get.

Cases:
[1, 0, 1, 1, 0, 1], 1 => 4
[0, 0, 0], 2 => 2
[], 3 => 0
[1, 1, 1], 0 => 3
[0], 0 => 0
[0, 1, 0, 1, 0, 0], 9 => 6
[1, 1, 0, 0, 1, 1, 1, 0, 1], 2 => 7
[0, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 1, 1, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 1, 0, 1, 1, 0, 0, 0, 1, 1, 1, 1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 1, 1, 1, 1, 0, 0, 0, 0, 1, 0, 1], 7 => 18

Hint: You do not need to choose the days to repair. What must be true of a run that can be repaired?
Approach: Look for the longest window that holds at most `repairs` zeros. Grow it on the right, and when it holds one zero too many, move the left side past the next zero. Both sides only move forward, so the time is O(n) and the memory O(1). Trying which zeros to change would be far too slow.

```python
def longest_repaired_streak(days, repairs):
    left = missed = best = 0
    for right, studied in enumerate(days):
        missed += studied == 0
        while missed > repairs:
            missed -= days[left] == 0
            left += 1
        best = max(best, right - left + 1)
    return best
```

## Longest run with few kinds
Level: intermediate
Function: longest_few_kinds(fruits: int[], kinds: int) -> int

`fruits[i]` is the kind of fruit on tree `i`. You pick from neighbouring trees and may collect at most `kinds` different kinds. Return the largest number of neighbouring trees you can pick from. `kinds` can be 0.

Cases:
[3, 1, 1, 3, 2, 3], 2 => 4
[1, 2, 3], 1 => 1
[], 2 => 0
[5, 5], 0 => 0
[5, 5, 5], 4 => 3
[1, 2, 1, 3, 3, 1, 4], 2 => 4
[1, 2, 3, 4, 1, 2], 3 => 3
[7, 2, 3, 7, 4, 5, 1, 4, 2, 1, 2, 3, 5, 7, 7, 6, 6, 2, 6, 5, 3, 2, 2, 2, 5, 6, 2, 5, 1, 6, 7, 2, 8, 8, 4, 4, 3, 5, 4, 1, 1, 7, 1, 6, 6, 8, 8, 3, 4, 8, 8, 6, 1, 5, 3, 1, 4, 1, 5, 6, 4, 7, 2, 6, 6, 2, 4, 1, 7, 1, 8, 2, 3, 3, 1, 5, 2, 5, 2, 1, 7, 5, 3, 4, 1, 5, 8, 5, 2, 6], 4 => 13

Hint: Which number tells you that a kind has left the window completely?
Approach: Keep a map from kind to its count inside the window. When the map holds too many kinds, drop trees on the left and remove a kind once its count reaches zero. Forgetting to remove it is the usual mistake, because the size of the map is then wrong. Time O(n), memory O(kinds).

```python
def longest_few_kinds(fruits, kinds):
    counts = {}
    left = best = 0
    for right, fruit in enumerate(fruits):
        counts[fruit] = counts.get(fruit, 0) + 1
        while len(counts) > kinds:
            dropped = fruits[left]
            counts[dropped] -= 1
            if counts[dropped] == 0:
                del counts[dropped]
            left += 1
        best = max(best, right - left + 1)
    return best
```

## Places where a mixed word hides
Level: intermediate
Function: mixed_places(text: string, word: string) -> int[]

Return every position in `text` where a run of neighbouring letters starts that uses exactly the letters of `word`, in any order. Give the positions from small to large. Runs may overlap. Both texts hold lowercase letters, and `word` is not empty.

Cases:
"tacocat", "cat" => [0, 4]
"aabab", "ab" => [1, 2, 3]
"", "a" => []
"ab", "abc" => []
"hello", "xyz" => []
"bacbca", "abbc" => [0]
"abcabcabcabcabcabcabcabcabcabcabcabcabcabcabcabcabcabcabcabc", "cab" => [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57]
"aaaaaaaaaaaaaaaaaaaaaaaaabaaaaaaaaaa", "aaab" => [22, 23, 24, 25]

Hint: All the runs you compare have the same length.
Hint: Between two neighbouring runs, only two counts change.
Approach: Slide a window as long as the word and keep, for each letter, how many are still needed. Also keep how many letters have a count that is not zero. When that number is zero, the window matches. Each step changes two letters, so the time is O(n), whatever the length of the word. Sorting every window would cost O(n * k log k).

```python
def mixed_places(text, word):
    needed = {}
    for letter in word:
        needed[letter] = needed.get(letter, 0) + 1
    wrong = len(needed)
    places = []

    def change(letter, amount):
        nonlocal wrong
        before = needed.get(letter, 0)
        needed[letter] = before + amount
        wrong += (needed[letter] != 0) - (before != 0)

    for right, letter in enumerate(text):
        change(letter, -1)
        if right >= len(word):
            change(text[right - len(word)], 1)
        if wrong == 0:
            places.append(right - len(word) + 1)
    return places
```

## Longest wall in one color
Level: intermediate
Function: longest_one_color(wall: string, buckets: int) -> int

Each letter in `wall` is the color of one tile, as a capital letter. With one bucket you can repaint one tile in any color. Return the length of the longest run of neighbouring tiles that can have a single color when you use at most `buckets` buckets.

Cases:
"RRGRB", 1 => 4
"ABC", 0 => 1
"", 2 => 0
"XYZ", 5 => 3
"AABBBAAB", 1 => 4
"QQQQ", 0 => 4
"ABABAB", 2 => 5
"AAABAAABAAABAAABAAABAAABAAABAAABAAABAAABCC", 6 => 27

Hint: In a given run, which color should win so that you repaint as little as possible?
Hint: A run works when its length minus its most common count is at most the number of buckets.
Approach: Grow the window and count the colors in it. If the window needs more buckets than you have, move the left side by one. It is enough to remember the highest count ever seen: a smaller true value could never make a longer answer, so the window simply slides without shrinking. Time O(n), memory O(1) for a fixed alphabet.

```python
def longest_one_color(wall, buckets):
    counts = {}
    left = most = 0
    for right, color in enumerate(wall):
        counts[color] = counts.get(color, 0) + 1
        most = max(most, counts[color])
        if right - left + 1 - most > buckets:
            counts[wall[left]] -= 1
            left += 1
    return len(wall) - left
```

## Runs with a small product
Level: intermediate
Function: small_products(factors: int[], limit: int) -> int

All `factors` are 1 or larger. Return how many runs of one or more neighbouring factors have a product that is smaller than `limit`. `limit` is zero or more.

Cases:
[2, 5, 3], 11 => 4
[4, 4], 4 => 0
[], 10 => 0
[1, 2], 1 => 0
[3, 7], 0 => 0
[9, 5, 2, 6, 1, 8], 60 => 13
[2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2], 1024 => 504
[1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1000, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], 1000 => 2550

Hint: When a run is good, what do you know about the shorter runs inside it?
Hint: For each right end, count the good runs that stop there.
Approach: For each right end, divide out factors on the left until the product is below the limit. Then every start from the left side up to the right end gives a good run, so add the window's length. A limit of 0 or 1 can never be met, and it must be handled first or the loop would run past the window. Time O(n), memory O(1). Starting each run from scratch takes O(n^2).

```python
def small_products(factors, limit):
    if limit <= 1:
        return 0
    left = runs = 0
    product = 1
    for right, factor in enumerate(factors):
        product *= factor
        while product >= limit:
            product //= factors[left]
            left += 1
        runs += right - left + 1
    return runs
```

## Cards from both ends
Level: intermediate
Function: best_hand(cards: int[], picks: int) -> int

The cards lie in a row and show their points. You take exactly `picks` cards. Each time you may take only the first or the last card of the row that is left. Return the largest total you can get. `picks` is at least 1 and at most the number of cards.

Cases:
[3, 8, 1, 2, 9], 2 => 12
[5, 1, 1, 7], 4 => 14
[6], 1 => 6
[1, 50, 1, 1], 1 => 1
[3, 3, 3, 3], 2 => 6
[9, 1, 1, 1, 1, 8, 7], 3 => 24
[1, 2, 3, 40, 3, 2, 1], 3 => 6
[35, 54, 63, 33, 11, 39, 44, 3, 10, 62, 2, 15, 37, 16, 40, 96, 84, 5, 80, 9, 18, 35, 95, 20, 28, 98, 92, 55, 10, 79, 53, 19, 90, 8, 5, 23, 42, 33, 46, 93, 41, 13, 53, 12, 3, 97, 43, 41, 50, 90, 96, 68, 85, 69, 81, 94, 80, 90, 83, 33, 76, 85, 8, 64, 48, 27, 45, 20, 81, 3, 32, 64, 92, 80, 55, 38, 27, 54, 50, 49], 30 => 1777

Hint: Look at the cards you leave behind. What shape do they have?
Approach: The cards that stay form one run of n - picks neighbours, so the best hand leaves the run with the smallest sum. The same idea from the other side: start with the first `picks` cards and swap them one by one for cards from the end. Time O(picks), memory O(1). Always taking the larger end card is a tempting mistake, because a large card can hide behind a small one. Trying both ends each time takes 2^picks steps.

```python
def best_hand(cards, picks):
    total = best = sum(cards[:picks])
    for swapped in range(1, picks + 1):
        total += cards[-swapped] - cards[picks - swapped]
        best = max(best, total)
    return best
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

## The highest wave in every window
Level: advanced
Function: window_peaks(waves: int[], width: int) -> int[]

Return the largest number in each run of `width` neighbouring numbers, from the first run to the last. `width` is at least 1 and at most the length of the list. Aim for O(n) time, whatever the width.

Cases:
[2, 9, 4, 1, 6], 3 => [9, 9, 6]
[5, 3], 1 => [5, 3]
[7], 1 => [7]
[4, 4, 4], 2 => [4, 4]
[9, 8, 7, 6, 5], 2 => [9, 8, 7, 6]
[-5, -9, -2, -7], 4 => [-2]
[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 39, 38, 37, 36, 35, 34, 33, 32, 31, 30, 29, 28, 27, 26, 25, 24, 23, 22, 21, 20, 19, 18, 17, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1], 25 => [24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 40, 40, 40, 40, 40, 40, 40, 40, 40, 40, 40, 40, 40, 40, 40, 40, 40, 40, 40, 40, 40, 40, 40, 40, 39, 38, 37, 36, 35, 34, 33, 32, 31, 30, 29, 28, 27, 26, 25]
[-41, 1, -45, 25, 25, -21, 31, 16, -31, 24, 18, -46, -47, -42, 50, -10, 30, -44, -47, -33, 20, -13, 17, -8, 41, 47, -39, 0, 40, 11, -4, -31, 10, 9, -41, 8, 45, 39, 19, 29, -36, 5, -22, -7, 14, 6, 49, 41, -15, -31, -37, 26, -5, -42, 27, -8, 8, 1, -27, -1], 12 => [31, 31, 31, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 47, 47, 47, 47, 47, 47, 47, 47, 47, 47, 47, 45, 45, 45, 45, 45, 45, 45, 45, 45, 49, 49, 49, 49, 49, 49, 49, 49, 49, 49, 49, 49, 41, 27]

Hint: If a later wave is higher, can an earlier and lower one ever be the answer again?
Hint: Keep only the waves that still have a chance. In which order do they stand?
Approach: Keep positions in a double-ended queue with falling heights. A new wave removes all lower or equal waves at the back, because they can never win again. The front is the highest, and it is removed once it has left the window. Each position enters and leaves once, so the time is O(n) and the memory O(width). Store positions and not heights, or you cannot tell when the front is out of date.

```python
from collections import deque


def window_peaks(waves, width):
    hopeful = deque()
    peaks = []
    for position, wave in enumerate(waves):
        while hopeful and waves[hopeful[-1]] <= wave:
            hopeful.pop()
        hopeful.append(position)
        if hopeful[0] <= position - width:
            hopeful.popleft()
        if position >= width - 1:
            peaks.append(waves[hopeful[0]])
    return peaks
```

## Runs with exactly this many kinds
Level: advanced
Function: exact_kind_runs(stamps: int[], kinds: int) -> int

`stamps[i]` is the kind of the stamp in place `i`. Return how many runs of one or more neighbouring stamps hold exactly `kinds` different kinds. `kinds` is at least 1.

Cases:
[1, 2, 1, 3], 2 => 4
[4, 4, 4], 1 => 6
[], 1 => 0
[1, 2, 3], 3 => 1
[5, 6, 5, 6, 5], 2 => 10
[4, 2, 4, 2, 3, 3, 4], 3 => 10
[1, 2, 3, 4, 5, 1, 2, 3, 4, 5, 1, 2, 3, 4, 5, 1, 2, 3, 4, 5, 1, 2, 3, 4, 5, 1, 2, 3, 4, 5, 1, 2, 3, 4, 5, 1, 2, 3, 4, 5, 1, 2, 3, 4, 5, 1, 2, 3, 4, 5, 1, 2, 3, 4, 5, 1, 2, 3, 4, 5, 1, 2, 3, 4, 5, 1, 2, 3, 4, 5], 5 => 2211
[3, 1, 4, 5, 4, 5, 3, 3, 5, 4, 4, 5, 1, 4, 6, 1, 1, 1, 3, 4, 6, 5, 1, 3, 5, 4, 2, 2, 5, 5, 3, 4, 2, 1, 5, 3, 6, 6, 3, 5, 3, 5, 5, 2, 2, 6, 1, 2, 3, 1, 3, 5, 4, 5, 5, 3, 1, 6, 2, 6, 3, 2, 4, 6, 1, 4, 5, 3, 6, 3, 2, 5, 3, 3, 5, 5, 1, 4, 3, 5], 3 => 152

Hint: Counting runs with at most k kinds is easy with one window.
Hint: How do two such counts give you the runs with exactly k kinds?
Approach: One window counts the runs with at most k kinds: for each right end, all starts inside the window work. Runs with exactly k kinds are those with at most k minus those with at most k - 1. Time O(n), memory O(kinds). A single window cannot count them directly, because for one right end the good starts do not reach to the edge of the window.

```python
def exact_kind_runs(stamps, kinds):
    def at_most(limit):
        counts = {}
        left = runs = 0
        for right, stamp in enumerate(stamps):
            counts[stamp] = counts.get(stamp, 0) + 1
            while len(counts) > limit:
                counts[stamps[left]] -= 1
                if counts[stamps[left]] == 0:
                    del counts[stamps[left]]
                left += 1
            runs += right - left + 1
        return runs

    return at_most(kinds) - at_most(kinds - 1)
```
