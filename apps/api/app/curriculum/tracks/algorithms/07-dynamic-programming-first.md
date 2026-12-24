---
title: Dynamic programming, the core patterns
level: intermediate
---

## From repeated calls to a table
**Dynamic programming**, short DP, solves a problem by solving smaller versions of it, each one only once. It fits when two things are true:

- **Optimal substructure**: the best answer can be built from best answers of smaller problems.
- **Overlapping subproblems**: the same small problems come up again and again.

If only the first is true, plain divide and conquer is enough. If the choices never hurt each other, greedy may be enough. DP is for the case where you must compare choices, and where the parts repeat.

### See the repetition

You pay an amount with the fewest coins, and coins can be used any number of times. The last coin that you put down is one of the coins, and you do not know which. So try each one and take the best: `fewest(a) = 1 + min(fewest(a - c))` over all coins c.

```python
def count_calls(coins, amount):
    calls = 0

    def fewest(left):
        nonlocal calls
        calls += 1
        if left == 0:
            return 0
        options = [fewest(left - c) for c in coins if c <= left]
        return 1 + min(options)

    return fewest(amount), calls


for amount in (6, 12, 24):
    print(amount, count_calls([1, 3, 4], amount))
```

Output:
```text
6 (2, 24)
12 (3, 441)
24 (6, 142129)
```

The answers are right, but the number of calls explodes. And yet there are only `amount + 1` different inputs. All other calls repeat work that was already done.

### Save the results

**Memoization** keeps the recursive code and stores each result under its input. In Python, a decorator does this for you.

```python
from functools import cache


def fewest_coins(coins, amount):
    @cache
    def fewest(left):
        if left == 0:
            return 0
        options = [fewest(left - c) for c in coins if c <= left]
        return 1 + min(options, default=float("inf"))

    answer = fewest(amount)
    return None if answer == float("inf") else answer


print(fewest_coins((1, 3, 4), 6), fewest_coins((5, 9), 13), fewest_coins((4,), 6))
```

Output:
```text
2 None None
```

Infinity stands for "not possible". It is a good choice for a minimum, because adding one keeps it infinite, and any real answer beats it. Values like -1 need extra checks everywhere.

### Fill a table

The other form goes from small to large and fills a list. It needs no recursion, so there is no depth limit, and it is usually faster.

```python
def fewest_coins(coins, amount):
    best = [0] + [float("inf")] * amount
    for value in range(1, amount + 1):
        for coin in coins:
            if coin <= value:
                best[value] = min(best[value], best[value - coin] + 1)
    print(best)
    return best[amount]


fewest_coins([1, 3, 4], 7)
```

Output:
```text
[0, 1, 2, 1, 1, 2, 2, 2]
```

Check one entry by hand. For 6, the choices are `best[5] + 1 = 3`, `best[3] + 1 = 2` and `best[2] + 1 = 3`, so 2 is right.

| Aspect | Memoization (top down) | Table (bottom up) |
|---|---|---|
| Form | recursion plus cache | loops |
| Order of work | comes by itself | you must choose it |
| Computes | only what is needed | usually all entries |
| Risk | recursion depth | wrong loop order |
| Memory | hard to reduce | often reduced to one or two rows |

### The five steps

Use this list for every DP problem in this course, and say the steps aloud in an interview.

1. **State.** Say in one sentence what `dp[i]` means. This is the hardest and most important step.
2. **Choice.** What can the last (or the first) decision be? Write `dp[i]` in terms of smaller states.
3. **Start.** Which smallest states do you know directly?
4. **Order.** In which order must the states be computed, so that the smaller ones are ready?
5. **Answer.** Which state holds the result? It is not always the last one.

The cost is the number of states times the work per state. For the coins, that is `amount` states with one step per coin: O(amount * coins).

### Find the state

Ask: "If I stop in the middle of building an answer, what must I know to continue in the best way?" Everything that you must know belongs to the state. Everything else must stay out, because each extra dimension multiplies the cost. For the coins, only the amount that is left matters, not which coins you used before.

If your state is too small, the formula cannot be written, or it is wrong. For example, if each coin may be used only once, the amount alone is not enough. You must also know which coins are still free.

### The usual mistakes

- Code before the state is clear. Write the sentence first.
- A cache on a function that also depends on a changing outer variable. The key must hold everything that affects the result.
- Lists as arguments of a cached function. They are not hashable. Pass indexes instead.
- Starting values that say "0 ways" where "1 way to do nothing" is right.

### Exercise

You climb stairs with n steps. Each step i has a price `price[i]` that you pay when you stand on it. You may go up one or two steps at a time, and you may start on step 0 or 1. Write `cheapest(price)`, the lowest cost to get above the last step, and go through the five steps. `cheapest([10, 15, 20])` returns 15.

### Solution

State: `dp[i]` is the lowest cost to stand on level i before paying for it. Choice: the last move came from i - 1 or i - 2, and you paid there. Start: `dp[0] = dp[1] = 0`. Order: i rises. Answer: `dp[n]`, the level above the last step.

```python
def cheapest(price):
    before, current = 0, 0
    for i in range(2, len(price) + 1):
        step = min(current + price[i - 1], before + price[i - 2])
        before, current = current, step
    return current


print(cheapest([10, 15, 20]), cheapest([1, 100, 1, 1, 1, 100, 1, 1, 100, 1]))
```

Output:
```text
15 6
```

Each state needs only the two before it, so two variables replace the table, and the memory is O(1).

### Key points

- DP needs best answers that are built from best smaller answers, and smaller problems that repeat.
- Memoization adds a cache to a recursion. A table fills the states from small to large.
- State, choice, start, order, answer: decide them before you write code.
- Cost is the number of states times the work per state.
- Use infinity for "not possible" in a minimum.

### Questions

Question: How can you tell that a problem may suit dynamic programming?
Answer: It asks for a best value, a count, or whether something is possible, and each decision leaves a smaller problem of the same kind. The same smaller problems come up through different decisions. If the greedy choice also fails on a small example, DP is likely the right tool.

Question: What is the difference between divide and conquer and dynamic programming?
Answer: Both combine answers of smaller problems. In divide and conquer the parts are independent and do not repeat, as in merge sort. In DP the same parts are needed many times, so their results are stored.

Question: When do you prefer memoization to a table?
Answer: When the recursive form is clearer, when only a small part of the states is really needed, or when the right order is hard to see, as on trees. A table avoids the recursion limit and makes it easy to reduce memory.

Question: How do you compute the time complexity of a DP solution?
Answer: Count the different states and multiply by the work for one state, not counting the time of the calls to other states. For the fewest coins that is O(amount * number of coins).

## Decisions along a line
The simplest DP problems go along a list or a text from left to right. The state is a position, and `dp[i]` depends on a few earlier positions. This lesson shows four classic problems. In each of them, look at the sentence that defines the state, because small differences in this sentence change the formula.

### Take or skip

Houses stand in a row, each with some money. You may not rob two neighbors. What is the most that you can take? Let `dp[i]` be the most money from the first i houses. For the last of them there are two choices. Skip it: `dp[i - 1]`. Take it: its money plus `dp[i - 2]`.

```python
def most_money(houses):
    skip_line, best = 0, 0
    for money in houses:
        skip_line, best = best, max(best, skip_line + money)
        print(money, "->", best)
    return best


most_money([2, 7, 9, 3, 1])
```

Output:
```text
2 -> 2
7 -> 7
9 -> 11
3 -> 11
1 -> 12
```

`best` is `dp[i - 1]` and `skip_line` is `dp[i - 2]`. The order of both assignments in one line matters, since the right side uses the old values.

What if the houses stand in a circle, so that the first and the last are neighbors? At least one of these two is not robbed. So solve the row without the first house and the row without the last house, and take the larger result. Turning a circle into two lines is a standard step.

### The best part without gaps

Find the largest sum of neighboring items. The first chapter solved this with divide and conquer in O(n log n). DP needs O(n). The state must say where the part ends: `dp[i]` is the largest sum of a part that ends exactly at position i. Such a part either continues the best part that ends at i - 1, or it begins fresh at i.

```python
def best_part(items):
    ending_here = best = items[0]
    for item in items[1:]:
        ending_here = max(item, ending_here + item)
        best = max(best, ending_here)
    return best


print(best_part([4, -6, 5, -1, 3, -9, 2]), best_part([-3, -1, -2]))
```

Output:
```text
7 -1
```

The answer is the maximum of all `dp[i]`, not the last one. This method is known as **Kadane's algorithm**. If you begin with 0 instead of the first item, a list of only negative numbers gives 0, which is wrong when the part may not be empty.

For the largest **product**, one value per position is not enough. A very small negative product can become the largest one when the next number is negative. So keep both the largest and the smallest product that end here.

```python
def best_product(items):
    low = high = best = items[0]
    for item in items[1:]:
        options = (item, low * item, high * item)
        low, high = min(options), max(options)
        best = max(best, high)
    return best


print(best_product([2, 3, -2, 4]), best_product([-2, 3, -4]))
```

Output:
```text
6 24
```

This is a general lesson: when the formula cannot be written with the state you have, add what is missing to the state.

### Count the ways to read a text

Letters are coded as numbers: A is 1, B is 2, up to Z is 26. In how many ways can a digit text be decoded? "12" can be AB or L. Let `dp[i]` be the number of ways for the first i digits. The last letter used one digit, if it is not 0, or two digits, if they form a number from 10 to 26.

```python
def ways_to_decode(digits):
    ways = [1] + [0] * len(digits)
    for i in range(1, len(digits) + 1):
        if digits[i - 1] != "0":
            ways[i] += ways[i - 1]
        if i >= 2 and 10 <= int(digits[i - 2 : i]) <= 26:
            ways[i] += ways[i - 2]
    return ways


for digits in ("226", "106", "30"):
    print(digits, ways_to_decode(digits))
```

Output:
```text
226 [1, 1, 2, 3]
106 [1, 1, 1, 1]
30 [1, 1, 0]
```

`ways[0]` is 1: there is one way to decode nothing. With 0 there, every result would be 0. In counting problems you add the choices, and in best value problems you take the minimum or maximum. The digit 0 is the trap in this task: it has no letter, so it only works as part of 10 or 20.

### Cut a text into known words

Can a text be cut into words from a list? `dp[i]` says whether the first i letters can be cut. The last word is one of the list, so `dp[i]` is true if some word ends at i and the text before it can be cut.

```python
def can_cut(text, words):
    reachable = [True] + [False] * len(text)
    for i in range(1, len(text) + 1):
        reachable[i] = any(
            text.endswith(word, 0, i) and reachable[i - len(word)]
            for word in words
        )
    return reachable[len(text)]


print(can_cut("applepenapple", ["apple", "pen"]))
print(can_cut("catsandog", ["cats", "dog", "sand", "and", "cat"]))
```

Output:
```text
True
False
```

The greedy idea "always take the longest word that fits" fails. For "cars" with the words "car", "ca" and "rs", it takes "car" and is stuck, while "ca" plus "rs" works. DP keeps every reachable position open.

### Exercise

You may work on day i only if you rest on the next two days. `pay[i]` is what day i pays. Write `best_pay(pay)`. `best_pay([5, 1, 1, 6, 9, 2, 8])` returns 19. Say the state and the choice first.

### Solution

State: `dp[i]` is the best pay from the first i days. Choice for day i: skip it, `dp[i - 1]`, or work, its pay plus `dp[i - 3]`, because the two days before must be free.

```python
def best_pay(pay):
    dp = [0] * (len(pay) + 3)
    for i, amount in enumerate(pay):
        dp[i + 3] = max(dp[i + 2], dp[i] + amount)
    return dp[-1]


print(best_pay([5, 1, 1, 6, 9, 2, 8]))
```

Output:
```text
19
```

The days with 5, 6 and 8 give 19. The table is shifted by three places, so the first days need no special case. The entries before them are 0.

### Key points

- For take or skip problems, compare the result without the item to the item plus the last state that is allowed.
- "Ends exactly at i" is the right state for parts without gaps, and the answer is the best over all i.
- If one value per position is not enough, add a second one, as for products.
- When counting ways, add the choices and start with one way for the empty input.
- Turn a circle into two lines, one without the first item and one without the last.

### Questions

Question: Why does the state for the largest sum of neighbors say "ends exactly at i" and not "within the first i items"?
Answer: To extend a part by the next item, you must know that it touches that item. "Within the first i items" does not tell you where the best part ends, so the formula cannot be written. The price is that the answer is the maximum over all states.

Question: How do you solve the house problem when the first and last house are neighbors?
Answer: At most one of the two can be taken. So run the normal solution once without the first house and once without the last house, and return the larger value. It stays O(n). A single house is a special case.

Question: Why does the count of decodings start with ways[0] = 1?
Answer: The empty text has exactly one decoding, the empty one. When a two digit letter covers the whole beginning, its number of ways comes from this entry. With 0, all counts would stay 0.

Question: Your maximum sum code returns 0 for the list -3, -1, -2. What is wrong?
Answer: The running value or the best value starts with 0, which stands for an empty part. If the part must hold at least one item, start both with the first item. Ask the interviewer whether an empty part is allowed.

## State machines
In some problems the choices of today depend on what you did yesterday, but only through a small fact: do you hold a share or not, are you resting or working, how many trades are left. List these situations as **states**, draw the allowed moves between them, and compute the best value of each state for each day. This is DP on a **state machine**.

### Two states for trading

You know the price of a share for each day. You may buy and sell as often as you like, but you hold at most one share. At the end of each day you are in one of two states:

```text
          buy: -price
   free  ------------->  hold
    ^                     |
    |     sell: +price    |
    +---------------------+
   (you may also stay in the same state)
```

Let `free` be the most money at the end of the day without a share, and `hold` the most money with one. Each state is the best over the arrows that lead into it:

- `free = max(free, hold + price)`
- `hold = max(hold, free - price)`

```python
def trade_freely(prices):
    free, hold = 0, float("-inf")
    for price in prices:
        free, hold = max(free, hold + price), max(hold, free - price)
        print(f"price {price}: free {free}, hold {hold}")
    return free


trade_freely([7, 1, 5, 3, 6])
```

Output:
```text
price 7: free 0, hold -7
price 1: free 0, hold -1
price 5: free 4, hold -1
price 3: free 4, hold 1
price 6: free 7, hold 1
```

Before the first day you hold nothing, so `hold` starts at minus infinity, which means "not possible". Both new values are computed from the old ones, in one line. The answer is `free`, because keeping a share at the end is never better than not having bought it.

### Change the rules, keep the frame

Interviewers like this problem because each new rule changes only the arrows or the states.

**One trade only.** You may buy just once, so buying always starts from 0 money: `hold = max(hold, -price)`. This is the same as keeping the lowest price so far.

**A fee per trade.** Subtract it when you sell: `free = max(free, hold + price - fee)`.

**A rest day after selling.** Now "free" is not one situation. After a sale you may not buy on the next day. Add a third state.

```python
def trade_with_rest(prices):
    ready, hold, rest = 0, float("-inf"), 0
    for price in prices:
        ready, hold, rest = (
            max(ready, rest),
            max(hold, ready - price),
            max(rest, hold + price),
        )
    return max(ready, rest)


print(trade_with_rest([1, 2, 3, 0, 2]))
```

Output:
```text
3
```

`rest` is the best value after a sale at the end of this day, and `ready` lags one day behind it. You can only buy from `ready`, so there is always a free day between a sale and the next purchase. The best plan is to buy at 1, sell at 2, rest, buy at 0 and sell at 2.

**At most k trades.** The number of trades is part of the situation. Keep `free[t]` and `hold[t]` for each number t of trades that were started.

```python
def trade_at_most(prices, k):
    free = [0] * (k + 1)
    hold = [float("-inf")] * (k + 1)
    for price in prices:
        for t in range(k, 0, -1):
            free[t] = max(free[t], hold[t] + price)
            hold[t] = max(hold[t], free[t - 1] - price)
    return free[k]


prices = [3, 2, 6, 5, 0, 3]
print([trade_at_most(prices, k) for k in (1, 2, 3)])
```

Output:
```text
[4, 7, 7]
```

A purchase moves from t - 1 trades to t. `free[t]` means "at most t trades", because it starts with 0. The cost is O(days * k). When k is at least half the number of days, the limit has no effect, and you can use the free version.

### Not only for trading

The same frame solves many tasks:

- Paint houses with three colors so that neighbors differ, with the lowest cost. State: the color of the last house.
- Plan days of work, sport or rest, where no activity may repeat on two days in a row. State: the last activity.
- Count binary texts of length n without two ones in a row. State: the last digit.
- Check a text against a pattern or a number format. State: the part of the format that you are in.

```python
def paint(costs):
    last = [0, 0, 0]
    for house in costs:
        last = [
            cost + min(last[other] for other in range(3) if other != color)
            for color, cost in enumerate(house)
        ]
    return min(last)


print(paint([[17, 2, 17], [16, 16, 5], [14, 3, 19]]))
```

Output:
```text
10
```

For each house and color, you add the best result of the houses before that ends in another color. The answer is the best of the three final states: 2 + 5 + 3.

### How to work

1. List the situations at the end of a step. Two situations are different if they allow different next moves.
2. Draw the arrows with their gain or cost, including "do nothing".
3. For each state, take the best over all incoming arrows, using the values of the day before.
4. Set impossible start states to minus or plus infinity.
5. Decide which states are allowed at the end.

> The most frequent bug is to overwrite one state and then use its new value for another state on the same day. Compute all new values first, or prove that the order does no harm.

### Exercise

Count the texts of length n made of the letters a and b that do not contain "bb". Write `without_bb(n)` with two states. `without_bb(3)` returns 5.

### Solution

```python
def without_bb(n):
    ends_a, ends_b = 1, 1
    for _ in range(n - 1):
        ends_a, ends_b = ends_a + ends_b, ends_a
    return ends_a + ends_b


print([without_bb(n) for n in range(1, 7)])
```

Output:
```text
[2, 3, 5, 8, 13, 21]
```

After any text you may write a. You may write b only after a text that ends in a. So the new count for "ends in a" is the sum of both, and the new count for "ends in b" is the old count for "ends in a". For n = 3 the texts are aaa, aab, aba, baa and bab.

### Key points

- List the situations that change what you may do next. They are the states.
- Each state takes the best over its incoming moves, using the values of the previous step.
- Impossible start states get minus infinity for a maximum.
- New rules usually add a state or change one arrow.
- A limit such as "at most k trades" becomes another dimension of the state.

### Questions

Question: How do you decide which states a state machine DP needs?
Answer: Ask what you must know at the end of a day to decide what is allowed tomorrow and what it is worth. Two situations with the same future options can be one state. For trading with a rest day you need three: holding, just sold, and ready to buy.

Question: Why does the holding state start at minus infinity instead of 0?
Answer: Before the first day it is impossible to hold a share. With 0, the program could sell a share that it never bought, and would report the first price as profit. Minus infinity never wins a maximum.

Question: How does a fee per trade change the solution?
Answer: Only one arrow changes. Subtract the fee once per trade, either when you buy or when you sell. The states and the O(n) cost stay the same.

Question: You may make at most k trades and there are n days. What is the cost, and when is the limit useless?
Answer: The table has a free and a hold value for each number of trades, so the time is O(n * k) and the memory O(k). A trade needs at least two days, so with k of n/2 or more the limit does nothing, and the O(n) version for unlimited trades is enough.

## Paths and squares in a grid
Many DP tables have two dimensions because the problem itself is a grid. A robot moves through a map, or you look for the largest square in a picture. The state is a cell, and the value comes from neighboring cells that were computed before.

### Count paths

A robot starts at the top left and moves only right or down. Some cells are blocked. How many paths lead to the bottom right cell? The last step into a cell came from above or from the left, so add both numbers.

```python
def count_paths(grid):
    columns = len(grid[0])
    ways = [0] * columns
    ways[0] = 1
    for row in grid:
        for c in range(columns):
            if row[c] == "#":
                ways[c] = 0
            elif c > 0:
                ways[c] += ways[c - 1]
        print(ways)
    return ways[-1]


count_paths(["....", ".#..", "...."])
```

Output:
```text
[1, 1, 1, 1]
[1, 0, 1, 2]
[1, 1, 2, 4]
```

This version needs only one row of memory. Before the update, `ways[c]` holds the number from the row above. After adding `ways[c - 1]`, which is already updated, it holds the number for the current cell. Work it out once on paper, because this trick returns in many problems.

Without blocked cells there is a direct formula. A path has a fixed number of right and down steps, and you only choose their order. So the count is a binomial coefficient, for example 10 for three rows and four columns.

### Cheapest path, and the path itself

Now each cell has a cost, and you want the cheapest path. Replace the sum by a minimum. Often you must return the path too. There are two ways. Store for each cell where you came from, or keep the full table and walk back from the goal, asking at each cell which neighbor explains its value.

```python
def cheapest_path(cost):
    rows, columns = len(cost), len(cost[0])
    best = [[0] * columns for _ in range(rows)]
    for r in range(rows):
        for c in range(columns):
            before = []
            if r > 0:
                before.append(best[r - 1][c])
            if c > 0:
                before.append(best[r][c - 1])
            best[r][c] = cost[r][c] + min(before, default=0)
    r, c = rows - 1, columns - 1
    path = [(r, c)]
    while (r, c) != (0, 0):
        if c == 0 or (r > 0 and best[r - 1][c] <= best[r][c - 1]):
            r -= 1
        else:
            c -= 1
        path.append((r, c))
    return best[-1][-1], path[::-1]


print(cheapest_path([[1, 3, 1], [1, 5, 1], [4, 2, 1]]))
```

Output:
```text
(7, [(0, 0), (0, 1), (0, 2), (1, 2), (2, 2)])
```

If you reduce the table to one row, you can no longer walk back. So decide first whether the path is needed.

> This works because the robot moves only right and down. If all four directions are allowed, a cell can depend on cells that come later, and there is no valid order. Then it is a shortest path problem, and you need Dijkstra's algorithm.

### Choose the direction of the work

In a triangle of numbers, you go from the top to the bottom and step to one of the two numbers below. From the top, the border cells have only one parent, and the answer is the best of the last row. From the bottom, each cell simply takes the better of its two children, and the answer is the top cell. Same cost, fewer special cases.

```python
def smallest_total(triangle):
    best = triangle[-1][:]
    for row in reversed(triangle[:-1]):
        best = [n + min(best[i], best[i + 1]) for i, n in enumerate(row)]
    return best[0]


print(smallest_total([[2], [3, 4], [6, 5, 7], [4, 1, 8, 3]]))
```

Output:
```text
11
```

Sometimes only one direction works at all. A hero walks to the bottom right, gains or loses health in each cell, and must never drop below 1. How much health is needed at the start? From the start, you do not know what the future asks for. From the goal backwards, the state "health needed when entering this cell" is clear: `max(1, min(right, down) - value)`.

### The largest square

Find the largest square of ones. Let `side[r][c]` be the side length of the largest square whose bottom right corner is at (r, c). If the cell is 1, the square is limited by the squares that end above, to the left, and diagonally above. The smallest of these three plus one is the answer for the cell.

```python
def largest_square(grid):
    columns = len(grid[0])
    side = [0] * (columns + 1)
    best = 0
    for row in grid:
        diagonal = 0
        for c in range(1, columns + 1):
            above = side[c]
            if row[c - 1] == "1":
                side[c] = 1 + min(above, side[c - 1], diagonal)
            else:
                side[c] = 0
            diagonal = above
            best = max(best, side[c])
    return best * best


print(largest_square(["10111", "10111", "11111", "10010"]))
```

Output:
```text
9
```

Why the minimum of three? A square of side s that ends here contains squares of side s - 1 that end above, left and diagonal. If one of the three is shorter, some cell of the larger square is zero. The variable `diagonal` saves the old value before it is overwritten. The sum of all `side` values, by the way, is the number of all squares of ones.

### The usual mistakes

- `[[0] * columns] * rows`, which repeats the same row object. Use a list comprehension.
- The first row and column handled wrongly. They have one neighbor, not two.
- A blocked start or goal, which needs the answer 0.
- Rows and columns mixed up when the grid is not a square. Test with a grid of 2 by 3.

### Exercise

You fall from any cell of the first row to the last row. In each step you go to the row below, to the same column or one column left or right. Write `falling_path(grid)`, the smallest sum. `falling_path([[2, 1, 3], [6, 5, 4], [7, 8, 9]])` returns 13.

### Solution

```python
def falling_path(grid):
    best = grid[0]
    for row in grid[1:]:
        best = [
            value + min(best[max(0, c - 1) : c + 2])
            for c, value in enumerate(row)
        ]
    return min(best)


print(falling_path([[2, 1, 3], [6, 5, 4], [7, 8, 9]]), falling_path([[-5]]))
```

Output:
```text
13 -5
```

The slice takes the two or three possible parents and handles the borders, because a slice may run past the end but not begin below zero. A new list per row avoids overwriting values that the next column still needs. The path 1, 5, 7 gives 13, and so does 1, 4, 8.

### Key points

- The state is a cell, and its value comes from cells that are already done.
- One row is enough when a cell needs only the row above and the current row.
- Keep the whole table, or a list of parents, when the path itself is asked for.
- Going backwards from the goal can remove special cases or make the state possible.
- Movement in all four directions is a shortest path problem and not a grid DP.

### Questions

Question: Why can you compute grid paths with only one row of memory?
Answer: A cell needs the value from above and the value from the left. Before the update, the entry for this column still holds the value from the row above, and the entry to its left already holds the new value of the current row. So adding both in place gives the right result.

Question: The robot may now move in all four directions, and cells have positive costs. Does the grid DP still work?
Answer: No, because cells would depend on each other in circles, and no fixed order computes them. Treat cells as nodes of a graph and use Dijkstra's algorithm. With equal costs, breadth first search is enough.

Question: Explain the formula for the largest square of ones.
Answer: The state is the side of the largest square that ends in this cell. A square of side s here needs squares of side s - 1 that end above, on the left and diagonally above. So the side is one plus the minimum of the three, or 0 if the cell is zero.

Question: When should you fill a DP table from the goal to the start?
Answer: When the value of a cell depends on what comes later, such as the least health that is needed to survive the rest of the way. It can also remove special cases, as in the triangle, where every cell has two children but not always two parents.

## Knapsack and subset sums
You have a bag that carries a limited weight, and items with a weight and a value. Which items should you take? This is the **knapsack problem**. It is the model for every task where you choose items under a limit: budgets, ad slots, servers, or a sum that must be reached exactly.

Sorting by value per weight and taking the best first fails. With capacity 10 and the items (weight 6, value 9), (5, 7) and (5, 7), the greedy rule takes the first item for 9, but the other two give 14.

### Each item at most once

The state needs two parts: which items you have considered, and how much capacity is left. Let `best[i][w]` be the largest value from the first i items with capacity w. For item i there are two choices. Leave it: `best[i - 1][w]`. Take it, if it fits: its value plus `best[i - 1][w - weight]`.

```python
def knapsack(items, capacity):
    best = [[0] * (capacity + 1)]
    for weight, value in items:
        above = best[-1]
        best.append([
            max(above[w], above[w - weight] + value) if weight <= w else above[w]
            for w in range(capacity + 1)
        ])
    taken, w = [], capacity
    for i in range(len(items), 0, -1):
        if best[i][w] != best[i - 1][w]:
            taken.append(items[i - 1])
            w -= items[i - 1][0]
    return best[-1][capacity], taken[::-1]


print(knapsack([(1, 1), (3, 4), (4, 5), (5, 7)], 7))
```

Output:
```text
(9, [(3, 4), (4, 5)])
```

The second loop finds the chosen items. If the value for capacity w changed when item i was allowed, item i was taken.

The cost is O(n * capacity). This looks polynomial, but the capacity is a number, and its size in bits is only its logarithm. If the capacity gets ten times larger, the work gets ten times larger, although the input is just one digit longer. Such an algorithm is called **pseudo-polynomial**. For very large capacities it is useless.

### One row and the direction of the loop

Each row needs only the row above, so one list is enough. Now the loop direction decides the meaning. The entry `best[w - weight]` must still be the value from before this item. If you go from large w to small w, it is. If you go upward, `best[w - weight]` may already contain this item, so the item can be used again.

```python
def fill(items, capacity, repeat):
    best = [0] * (capacity + 1)
    for weight, value in items:
        if repeat:
            sizes = range(weight, capacity + 1)
        else:
            sizes = range(capacity, weight - 1, -1)
        for w in sizes:
            best[w] = max(best[w], best[w - weight] + value)
    return best


print("once  ", fill([(2, 3), (3, 4)], 7, repeat=False))
print("repeat", fill([(2, 3), (3, 4)], 7, repeat=True))
```

Output:
```text
once   [0, 0, 3, 4, 4, 7, 7, 7]
repeat [0, 0, 3, 4, 6, 7, 9, 10]
```

Upward is not a mistake in itself. It is exactly right for the **unbounded knapsack**, where each item may be used any number of times.

### Can you reach a sum?

If only the sum matters, the table holds True or False. Example: can a list be split into two groups with equal sums? The total must be even, and some subset must reach half of it.

```python
def can_split(numbers):
    total = sum(numbers)
    if total % 2:
        return False
    half = total // 2
    reachable = {0}
    for number in numbers:
        reachable |= {s + number for s in reachable if s + number <= half}
    return half in reachable


print(can_split([1, 5, 11, 5]), can_split([1, 2, 3, 5]))
```

Output:
```text
True False
```

The set on the right side is built completely before it is joined, so a number is never used twice. The same idea answers "make two groups with the smallest difference": find the reachable sum that is closest to half.

### Count the ways, and mind the loop order

In how many ways can coins of 1, 2 and 5 pay the amount 5, if coins repeat? Two programs differ only in the order of the loops, and they answer two different questions.

```python
def count_ways(coins, amount):
    sets = [1] + [0] * amount
    for coin in coins:
        for a in range(coin, amount + 1):
            sets[a] += sets[a - coin]
    orders = [1] + [0] * amount
    for a in range(1, amount + 1):
        orders[a] = sum(orders[a - coin] for coin in coins if coin <= a)
    return sets[amount], orders[amount]


print(count_ways([1, 2, 5], 5))
```

Output:
```text
(4, 9)
```

With the coins outside, all uses of coin 1 come before all uses of coin 2, so 1 + 2 + 2 is counted once. With the amounts outside, the last coin can be any coin at any time, so 1 + 2 + 2, 2 + 1 + 2 and 2 + 2 + 1 are three ways.

| Task | Outer loop | Inner loop |
|---|---|---|
| each item once | items | capacity downward |
| items repeat, order does not matter | items | capacity upward |
| items repeat, order matters | capacity upward | items |

### Problems in disguise

- **Plus and minus signs.** Give each number a sign so that the result is T. If P is the sum of the numbers with plus, then P - (total - P) = T, so P = (total + T) / 2. Count the subsets with sum P.
- **Last stone.** Smash stones against each other and make the rest as small as possible. This is the split into two groups with the smallest difference.
- **Two limits.** Each file needs disk space and memory. Use a table with two capacities, and loop both downward.

### Exercise

Write `sign_ways(numbers, target)`, the number of ways to put plus or minus before each number so that the result is the target. `sign_ways([1, 1, 1, 1, 1], 3)` returns 5. Use the formula for P.

### Solution

```python
def sign_ways(numbers, target):
    total = sum(numbers)
    if abs(target) > total or (total + target) % 2:
        return 0
    goal = (total + target) // 2
    ways = [1] + [0] * goal
    for number in numbers:
        for s in range(goal, number - 1, -1):
            ways[s] += ways[s - number]
    return ways[goal]


print(sign_ways([1, 1, 1, 1, 1], 3), sign_ways([2, 3], 4), sign_ways([0, 1], 1))
```

Output:
```text
5 0 2
```

The plus group must sum to 4 in the first call, and there are 5 ways to choose four of five ones. The inner loop goes down because each number is used once. A zero doubles the number of ways, since both signs are allowed, and the loop handles it correctly.

### Key points

- State: the items considered so far and the capacity. Choice: leave or take.
- With one row, loop the capacity downward for single use and upward for repeated use.
- Coins outside counts combinations. Amounts outside counts orders.
- The cost O(n * capacity) is pseudo-polynomial, so it depends on the size of the number.
- Equal split, plus and minus signs, and smallest difference are subset sums in disguise.

### Questions

Question: Why do you loop the capacity from high to low when each item may be used once?
Answer: With one list, the entry for the smaller capacity must still be the result without the current item. Going down, you read entries that were not updated yet. Going up, you would read an entry that may already contain the item, and use it twice.

Question: Is the knapsack algorithm a polynomial time algorithm?
Answer: No, it is pseudo-polynomial. Its time O(n * capacity) grows with the value of the capacity, while the input holds only its digits. Doubling the number of digits squares the work. The problem is NP-hard in general.

Question: Two solutions for counting coin payments give 4 and 9 for the same input. How can both be right?
Answer: They answer different questions. With coins in the outer loop, each set of coins is counted once. With amounts in the outer loop, different orders of the same coins count separately. Read the task to see which is asked.

Question: How do you find which items are in the best bag, not only its value?
Answer: Keep the full table. Start at the last item and the full capacity. If the value differs from the row above, the item was taken, so subtract its weight. Then go one row up and repeat. With a single row this information is lost.
