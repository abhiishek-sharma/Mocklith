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

## The cheapest way across a field
Level: basic
Function: cheapest_way(costs: int[][]) -> int

Each cell of `costs` holds the price for stepping on it. You start in the top left cell and move only right or down until you are in the bottom right cell. Return the lowest total price, including the first and the last cell. The field has at least one cell, and prices are zero or more.

Cases:
[[1, 4, 2], [2, 7, 1], [6, 1, 3]] => 11
[[5, 1], [2, 9]] => 15
[[6]] => 6
[[1, 2, 3, 4]] => 10
[[4], [0], [4]] => 8
[[0, 0], [0, 0]] => 0
[[1, 1, 9, 9], [9, 1, 9, 9], [9, 1, 1, 1], [9, 9, 9, 1]] => 7
[[0, 3, 6, 9, 2, 5, 8, 1, 4, 7, 0, 3, 6, 9], [5, 8, 1, 4, 7, 0, 3, 6, 9, 2, 5, 8, 1, 4], [0, 3, 6, 9, 2, 5, 8, 1, 4, 7, 0, 3, 6, 9], [5, 8, 1, 4, 7, 0, 3, 6, 9, 2, 5, 8, 1, 4], [0, 3, 6, 9, 2, 5, 8, 1, 4, 7, 0, 3, 6, 9], [5, 8, 1, 4, 7, 0, 3, 6, 9, 2, 5, 8, 1, 4], [0, 3, 6, 9, 2, 5, 8, 1, 4, 7, 0, 3, 6, 9], [5, 8, 1, 4, 7, 0, 3, 6, 9, 2, 5, 8, 1, 4], [0, 3, 6, 9, 2, 5, 8, 1, 4, 7, 0, 3, 6, 9], [5, 8, 1, 4, 7, 0, 3, 6, 9, 2, 5, 8, 1, 4], [0, 3, 6, 9, 2, 5, 8, 1, 4, 7, 0, 3, 6, 9], [5, 8, 1, 4, 7, 0, 3, 6, 9, 2, 5, 8, 1, 4], [0, 3, 6, 9, 2, 5, 8, 1, 4, 7, 0, 3, 6, 9], [5, 8, 1, 4, 7, 0, 3, 6, 9, 2, 5, 8, 1, 4]] => 81

Hint: From which two cells can you enter a cell?
Approach: The best price of a cell is its own price plus the lower of the best prices above and on the left. Go row by row, so both are already known. Only one row of best prices is needed at a time. Time O(cells), memory O(columns). Always stepping to the cheaper neighbour can lead into an expensive corner, and trying every way takes exponential time.

```python
def cheapest_way(costs):
    best = [float("inf")] * len(costs[0])
    best[0] = 0
    for row in costs:
        for column, cost in enumerate(row):
            if column:
                best[column] = min(best[column], best[column - 1])
            best[column] += cost
    return best[-1]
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

## How many ways to pay
Level: intermediate
Function: ways_to_pay(coins: int[], amount: int) -> int

`coins` holds different coin values above 0, and you have as many of each as you like. Return the number of ways to pay exactly `amount`. Two ways are different if they use some coin a different number of times, so the order of the coins does not matter. There is one way to pay 0. The answer fits in a normal integer.

Cases:
[1, 3, 4], 6 => 4
[5], 7 => 0
[2, 3], 0 => 1
[], 4 => 0
[7], 21 => 1
[3, 6, 10], 19 => 2
[10, 5, 2, 1], 50 => 341
[1, 3, 8, 15, 40, 90], 500 => 406273

Hint: How can you avoid counting 1 + 3 and 3 + 1 as two ways?
Hint: Allow the coins one kind after the other.
Approach: Let ways[a] be the number of ways to pay a with the coins allowed so far. Adding a new coin c gives ways[a] += ways[a - c], from small to large amounts, so the coin can be used many times. The loop over coins must be the outer one. With the amounts outside, you would count orders instead of groups. Time O(coins * amount), memory O(amount).

```python
def ways_to_pay(coins, amount):
    ways = [1] + [0] * amount
    for coin in coins:
        for total in range(coin, amount + 1):
            ways[total] += ways[total - coin]
    return ways[amount]
```

## What two playlists share
Level: intermediate
Function: shared_order(first: int[], second: int[]) -> int

Each list holds song numbers in the order in which they are played. You may delete songs from both lists, but not change the order. Return the largest number of songs that can be left so that both lists are the same.

Cases:
[4, 1, 7, 3], [1, 9, 3, 4] => 2
[5, 6], [7] => 0
[], [1, 2] => 0
[8], [8] => 1
[1, 2, 3], [3, 2, 1] => 1
[2, 2, 2, 2], [2, 2] => 2
[1, 3, 5, 7, 9, 2], [3, 1, 5, 9, 7, 2] => 4
[2, 3, 4, 2, 4, 4, 5, 2, 6, 2, 6, 4, 5, 2, 2, 6, 4, 4, 4, 6, 3, 4, 2, 6, 6, 3, 4, 1, 3, 6, 6, 2, 5, 4, 4, 1, 4, 5, 1, 3, 1, 3, 4, 2, 3], [4, 6, 5, 5, 3, 6, 4, 4, 6, 2, 3, 2, 5, 4, 1, 4, 5, 2, 6, 4, 4, 3, 3, 2, 2, 6, 5, 6, 6, 2, 6, 4, 5, 3, 4, 5, 4, 3, 1, 1, 1, 6, 2, 3, 4] => 25

Hint: Compare the last songs. What can you do when they are equal, and what when they differ?
Hint: The answer for two lists depends on the answers for shorter starts of them.
Approach: Let the table hold the answer for the first i songs of one list and the first j of the other. Equal last songs add 1 to the answer without both of them. Otherwise one of the two last songs is useless, so take the better answer without the one or without the other. Time O(n * m), and one row of memory is enough. Trying all selections takes 2^n steps. Tools that show the difference between two files work like this.

```python
def shared_order(first, second):
    row = [0] * (len(second) + 1)
    for song in first:
        diagonal = 0
        for j, other in enumerate(second, 1):
            above = row[j]
            row[j] = diagonal + 1 if song == other else max(above, row[j - 1])
            diagonal = above
    return row[-1]
```

## Pack the best bag
Level: intermediate
Function: best_bag(weights: int[], values: int[], limit: int) -> int

Item `i` weighs `weights[i]` and is worth `values[i]`. Each item exists once and cannot be split. Choose items with a total weight of at most `limit` and return the largest total value. Weights are above 0, values and `limit` are zero or more.

Cases:
[4, 3, 2], [10, 7, 5], 5 => 12
[6], [30], 5 => 0
[], [], 10 => 0
[5], [9], 5 => 9
[5, 4, 4], [11, 8, 8], 8 => 16
[1, 1, 1], [2, 3, 4], 0 => 0
[2, 3, 5, 6, 8], [4, 3, 8, 9, 11], 17 => 24
[8, 19, 13, 7, 18, 12, 6, 17, 11, 5, 16, 10, 4, 15, 9, 3, 14, 8, 19, 13, 7, 18, 12, 6, 17, 11, 5, 16, 10, 4, 15, 9, 3, 14, 8, 19], [13, 38, 22, 47, 31, 15, 40, 24, 49, 33, 17, 42, 26, 10, 35, 19, 44, 28, 12, 37, 21, 46, 30, 14, 39, 23, 48, 32, 16, 41, 25, 50, 34, 18, 43, 27], 100 => 556

Hint: The item with the best value per weight is not always part of the answer. Look for a small example.
Hint: For each item there are two choices. What do you need to know about the rest of the bag?
Approach: Let best[w] be the largest value for a bag that holds weight w. For each item, compare leaving it with taking it, which gives its value plus best[w - weight]. Go through w from high to low, so that each item is used at most once. Going up would allow it many times. Time O(n * limit), memory O(limit). For huge limits and few items, trying all choices in a smart way can be better.

```python
def best_bag(weights, values, limit):
    best = [0] * (limit + 1)
    for weight, value in zip(weights, values):
        for room in range(limit, weight - 1, -1):
            best[room] = max(best[room], best[room - weight] + value)
    return best[limit]
```

## Read the secret digits
Level: intermediate
Function: readings(digits: string) -> int

In a secret code, `1` stands for A, `2` for B and so on up to `26` for Z. The numbers are written without gaps, so `12` can be AB or L. A number never starts with 0. Return how many different texts `digits` can stand for, or 0 if it stands for none. `digits` holds at least one digit, and the answer fits in a normal integer.

Cases:
"123" => 3
"105" => 1
"0" => 0
"27" => 1
"2020" => 1
"301" => 0
"1201234" => 3
"11111111111111111111111111111111111111111111" => 1134903170

Hint: The last letter was made from one digit or from two.
Hint: Which digits can never stand alone?
Approach: The readings of the first n digits are those of the first n - 1, if the last digit is not 0, plus those of the first n - 2, if the last two digits form a number from 10 to 26. Two variables are enough. Time O(n), memory O(1). The zeros need care: 0 only works as part of 10 or 20. Plain recursion doubles its work at almost every digit and is far too slow for 44 ones.

```python
def readings(digits):
    before, now = 0, 1
    previous = ""
    for digit in digits:
        ways = now if digit != "0" else 0
        if previous and 10 <= int(previous + digit) <= 26:
            ways += before
        before, now, previous = now, ways, digit
    return now
```

## The largest product of a run
Level: intermediate
Function: largest_product(numbers: int[]) -> int

Return the largest product of any run of one or more neighbouring numbers. The list is not empty and can hold negative numbers and zeros. All products fit in a normal integer.

Cases:
[2, -5, 3, -1] => 30
[-4] => -4
[-6, 0, -2] => 0
[0, 0] => 0
[3, -1, 4] => 4
[-1, -2, -3, 0, 7] => 7
[-2, -3, -4] => 12
[1, -2, 1, 2, -1, 1, -2, 3, 1, -1, 2, 1, -1, 1, 1, -3, 1, 1] => 144

Hint: A very small negative product is not useless. When does it become the best one?
Approach: For each position, keep the largest and the smallest product of a run that ends there. With a negative number they change roles, since the smallest times a negative number becomes the largest. Each new value is the number alone, or the number times one of the two old values. Time O(n), memory O(1). Keeping only the largest product, as for sums, fails for lists such as 2, -5, 3, -1.

```python
def largest_product(numbers):
    high = low = best = numbers[0]
    for number in numbers[1:]:
        options = (number, number * high, number * low)
        high, low = max(options), min(options)
        best = max(best, high)
    return best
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

## A few good trades
Level: advanced
Function: few_trades(prices: int[], trades: int) -> int

`prices[i]` is the price of one share on day `i`. A trade buys one share and sells it on a later day. You can hold at most one share at a time, and you may sell and buy again on the same day. Return the largest total profit with at most `trades` trades, or 0 if no trade makes a profit. `trades` is zero or more.

Cases:
[4, 1, 6, 3, 8], 1 => 7
[4, 1, 6, 3, 8], 2 => 10
[], 2 => 0
[9, 7, 4], 3 => 0
[1, 5, 2, 8], 0 => 0
[2, 3, 5, 8, 9], 100 => 7
[3, 9, 1, 4, 2, 10, 5, 6], 2 => 15
[4, 84, 93, 36, 3, 62, 71, 45, 31, 56, 4, 9, 39, 17, 77, 39, 64, 37, 39, 56, 44, 51, 25, 60, 50, 40, 94, 5, 67, 46, 23, 80, 98, 29, 78, 35, 83, 64, 88, 60, 22, 36, 53, 86, 36, 88, 25, 25, 89, 3, 5, 58, 23, 5, 91, 73, 96, 39, 68, 79], 5 => 433

Hint: On any day you either hold a share or not, and some trades are already used. What is the best cash for each case?
Approach: For each number of trades, keep two values: the best cash while holding a share, and the best cash after selling it. On each day, holding improves by buying with the cash after one trade less, and selling improves by selling the held share. Time O(days * trades), memory O(trades). If there are at least as many trades as half of the days, simply add all rises, which avoids needless work for a huge limit. Taking the few largest rises is wrong, because two rises can belong to one trade.

```python
def few_trades(prices, trades):
    if trades >= len(prices) // 2:
        return sum(max(later - price, 0) for price, later in zip(prices, prices[1:]))
    holding = [float("-inf")] * (trades + 1)
    cash = [0] * (trades + 1)
    for price in prices:
        for trade in range(1, trades + 1):
            holding[trade] = max(holding[trade], cash[trade - 1] - price)
            cash[trade] = max(cash[trade], holding[trade] + price)
    return cash[trades]
```

## Saw the plank
Level: advanced
Function: sawing_cost(length: int, marks: int[]) -> int

A plank is `length` units long. `marks` holds the different places, in units from the left end and in any order, where it must be cut. All of them lie inside the plank. A cut costs as much as the length of the piece you cut at that moment. Choose the order of the cuts and return the smallest total cost.

Cases:
10, [2, 7] => 17
8, [4] => 8
5, [] => 0
9, [1, 2, 3] => 14
9, [8, 5, 3, 1] => 21
100, [50, 25, 75] => 200
20, [1, 19, 10, 11, 9] => 51
1000, [1, 4, 9, 16, 25, 36, 49, 64, 81, 100, 121, 144, 169, 196, 225, 256, 289, 324, 361, 400, 441, 484, 529, 576, 625, 676, 729, 784, 841, 900, 961] => 4769

Hint: After the first cut, the two pieces have nothing to do with each other any more.
Hint: Which numbers describe a piece completely?
Approach: Sort the marks and add both ends. A piece is given by its two borders. Its cost is its length plus the best costs of the two parts, for the best first cut inside it. Solve narrow pieces first, then wider ones. Time O(m^3) for m marks, memory O(m^2). Cutting nearest to the middle each time is a good guess, but not always the cheapest. This pattern, where you choose a split inside a range, also solves the best order for multiplying matrices.

```python
def sawing_cost(length, marks):
    places = [0, *sorted(marks), length]
    count = len(places)
    cost = [[0] * count for _ in range(count)]
    for width in range(2, count):
        for left in range(count - width):
            right = left + width
            cheapest = min(cost[left][cut] + cost[cut][right] for cut in range(left + 1, right))
            cost[left][right] = places[right] - places[left] + cheapest
    return cost[0][-1]
```

## Names that fit a pattern
Level: advanced
Function: fits_pattern(name: string, pattern: string) -> bool

In `pattern`, `?` stands for exactly one letter and `*` stands for any number of letters, also none. Every other character is a lowercase letter that stands for itself. `name` holds lowercase letters. Return true if the pattern fits the whole name, not only a part of it.

Cases:
"report", "re*t" => true
"report", "re?t" => false
"", "**" => true
"", "?" => false
"abc", "abc*" => true
"mango", "*a*?o" => true
"abcabcabd", "*abc*abd" => true
"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaab", "*a*a*a*a*a*a*a*a*a*a*a*a*c" => false

Hint: Only the star gives you a choice. It either takes one more letter or it ends.
Hint: Store for each start of the pattern and each start of the name whether they fit.
Approach: Let the table say if the first i characters of the pattern fit the first j letters of the name. A letter or a question mark needs a fit without the last character on both sides. A star fits if the pattern without it fits, or if the pattern with it fits a name that is one letter shorter. Time O(n * m), and one row of memory is enough. Trying all lengths for each star with recursion can take exponential time, as many stars show.

```python
def fits_pattern(name, pattern):
    fits = [True] + [False] * len(name)
    for symbol in pattern:
        diagonal = fits[0]
        fits[0] = fits[0] and symbol == "*"
        for j, letter in enumerate(name, 1):
            above = fits[j]
            if symbol == "*":
                fits[j] = above or fits[j - 1]
            else:
                fits[j] = diagonal and symbol in ("?", letter)
            diagonal = above
    return fits[-1]
```

## A round tour of all huts
Level: advanced
Function: round_tour(minutes: int[][]) -> int

`minutes[i][j]` is the walking time from hut `i` to hut `j`. It can differ from the time back. Start at hut 0, visit every other hut exactly once and return to hut 0. Return the smallest total time. There is at least one hut, and at most 15. With a single hut the time is 0.

Cases:
[[0, 3, 9], [8, 0, 2], [1, 7, 0]] => 6
[[0, 5], [6, 0]] => 11
[[0]] => 0
[[0, 1, 1, 1], [1, 0, 1, 1], [1, 1, 0, 1], [1, 1, 1, 0]] => 4
[[0, 4, 9, 7], [6, 0, 2, 8], [3, 5, 0, 1], [9, 2, 6, 0]] => 14
[[0, 3, 6, 2, 5, 1, 4], [3, 0, 3, 1, 2, 2, 1], [6, 3, 0, 4, 1, 5, 2], [2, 1, 4, 0, 3, 1, 2], [5, 2, 1, 3, 0, 4, 1], [1, 2, 5, 1, 4, 0, 3], [4, 1, 2, 2, 1, 3, 0]] => 12
[[0, 8, 15, 22, 6, 13, 20, 4, 11, 18, 2, 9], [2, 0, 16, 23, 7, 14, 21, 5, 12, 19, 3, 10], [5, 12, 0, 3, 10, 17, 1, 8, 15, 22, 6, 13], [10, 17, 1, 0, 15, 22, 6, 13, 20, 4, 11, 18], [17, 1, 8, 15, 0, 6, 13, 20, 4, 11, 18, 2], [3, 10, 17, 1, 8, 0, 22, 6, 13, 20, 4, 11], [14, 21, 5, 12, 19, 3, 0, 17, 1, 8, 15, 22], [4, 11, 18, 2, 9, 16, 23, 0, 14, 21, 5, 12], [19, 3, 10, 17, 1, 8, 15, 22, 0, 13, 20, 4], [13, 20, 4, 11, 18, 2, 9, 16, 23, 0, 14, 21], [9, 16, 23, 7, 14, 21, 5, 12, 19, 3, 0, 17], [7, 14, 21, 5, 12, 19, 3, 10, 17, 1, 8, 0]] => 37

Hint: Suppose you stand at a hut in the middle of the tour. What about the past matters for the rest?
Hint: Which huts were visited matters, but not their order. A number with one bit per hut can store that.
Approach: Let best[visited][last] be the smallest time to start at hut 0, visit exactly the huts in `visited`, and stand at `last`. From there, go to each hut that is missing. At the end, add the way back to hut 0. Time O(2^n * n^2), memory O(2^n * n). For 12 huts that is about half a million steps, while trying all orders takes almost 40 million, and the gap grows fast. Always walking to the nearest hut is quick but not always the best.

```python
def round_tour(minutes):
    huts = len(minutes)
    everything = (1 << huts) - 1
    best = [[float("inf")] * huts for _ in range(1 << huts)]
    best[1][0] = 0
    for visited in range(1, everything + 1, 2):
        for last in range(huts):
            time = best[visited][last]
            if time == float("inf"):
                continue
            for hut in range(huts):
                if not visited & (1 << hut):
                    after = visited | (1 << hut)
                    best[after][hut] = min(best[after][hut], time + minutes[last][hut])
    return min(best[everything][last] + minutes[last][0] for last in range(huts))
```
