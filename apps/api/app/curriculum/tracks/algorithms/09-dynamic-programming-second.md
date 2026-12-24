---
title: Dynamic programming, the harder patterns
level: advanced
---

## Longest increasing subsequence
A **subsequence** keeps the order of the items but may leave gaps. In `[3, 10, 4, 7, 5, 8]` the items 3, 4, 7, 8 form a subsequence that always rises. Finding the longest rising one is a model for many tasks: the most boxes that fit into each other, the longest chain of versions, or the fewest items to delete so that a list is sorted.

### The table in O(n²)

You cannot use "the longest one within the first i items" as the state, because you would not know its last value, and the next item must be larger than that. So fix the end: `length[i]` is the longest rising subsequence that ends exactly at item i. Its second to last item is some earlier item j with a smaller value.

```python
def longest_rising(items):
    length = [1] * len(items)
    before = [None] * len(items)
    for i in range(len(items)):
        for j in range(i):
            if items[j] < items[i] and length[j] + 1 > length[i]:
                length[i] = length[j] + 1
                before[i] = j
    print(length)
    i = max(range(len(items)), key=length.__getitem__)
    result = []
    while i is not None:
        result.append(items[i])
        i = before[i]
    return result[::-1]


print(longest_rising([3, 10, 4, 7, 5, 8]))
```

Output:
```text
[1, 2, 2, 3, 3, 4]
[3, 4, 7, 8]
```

`before` remembers the choice that gave the best value, so that the subsequence itself can be rebuilt. The answer is the maximum over all ends. If the question asks for the number of such subsequences, keep a second list with counts: when you find a better length, copy the count of j, and when you find an equal length, add it.

### Faster with binary search

For 200,000 items O(n²) is too slow. Look at the problem from the side of the length. For each length L, keep the smallest value with which a rising subsequence of length L can end. A small end is always better, because more items can follow it.

Call this list `tails`. It is always sorted, since the best end for length L is smaller than the best end for length L + 1. For a new item, find the first tail that is not smaller, and replace it. If there is none, the item extends the longest one.

```python
from bisect import bisect_left


def rising_length(items):
    tails = []
    for item in items:
        place = bisect_left(tails, item)
        if place == len(tails):
            tails.append(item)
        else:
            tails[place] = item
        print(item, tails)
    return len(tails)


print(rising_length([3, 10, 4, 7, 5, 8]))
```

Output:
```text
3 [3]
10 [3, 10]
4 [3, 4]
7 [3, 4, 7]
5 [3, 4, 5]
8 [3, 4, 5, 8]
4
```

The cost is O(n log n). The list `tails` has the right length, but it is not always a real subsequence. After `[3, 4, 7]`, the item 5 replaced 7, and 8 came after it, which happens to be valid here. For `[2, 5, 1]` the list ends as `[1, 5]`, which never occurs in this order. Say this before the interviewer asks.

`bisect_left` gives strictly rising sequences. If equal neighbors are allowed, use `bisect_right`.

### Problems with the same core

**Boxes in boxes.** Each envelope has a width and a height, and one fits into another only if both are smaller. Sort by width, and find the longest rising subsequence of the heights. Envelopes with the same width must not be nested, so sort equal widths by falling height. Then no two of them can both be in a rising sequence.

```python
from bisect import bisect_left


def most_nested(envelopes):
    envelopes = sorted(envelopes, key=lambda e: (e[0], -e[1]))
    tails = []
    for _, height in envelopes:
        place = bisect_left(tails, height)
        tails[place : place + 1] = [height]
    return len(tails)


print(most_nested([(5, 4), (6, 4), (6, 7), (2, 3)]), most_nested([(1, 1), (1, 2)]))
```

Output:
```text
3 1
```

The slice assignment replaces the item at `place`, or appends when `place` is the end.

**Fewest deletions.** To make a list sorted by deleting items, keep the longest rising subsequence: n minus its length.

**Up and then down.** For the longest part that first rises and then falls, compute the longest rising one that ends at each i, and the longest falling one that begins at each i. The answer is the largest sum minus one.

**Every item divides the next.** Sort the numbers and use the O(n²) table with the condition `items[i] % items[j] == 0`. The relation must carry over: if a divides b and b divides c, then a divides c. That is why it is enough to look at the last item.

### The usual mistakes

- Reading the answer from the last entry instead of the maximum.
- Mixing up strictly rising and not falling.
- Returning `tails` as the subsequence.
- Confusing it with a part without gaps, which needs only one pass.

### Exercise

People stand in a row with given heights. Write `fewest_out(heights)`, the smallest number of people who must leave so that the row first rises strictly and then falls strictly. Both sides may have length zero. `fewest_out([4, 6, 5, 8, 7, 3])` returns 1.

### Solution

```python
def fewest_out(heights):
    def rising(items):
        length = []
        for i, item in enumerate(items):
            fits = [length[j] for j in range(i) if items[j] < item]
            length.append(1 + max(fits, default=0))
        return length

    up = rising(heights)
    down = rising(heights[::-1])[::-1]
    longest = max(a + b - 1 for a, b in zip(up, down))
    return len(heights) - longest


print(fewest_out([4, 6, 5, 8, 7, 3]), fewest_out([1, 2, 3]))
```

Output:
```text
1 0
```

The longest falling subsequence that begins at i is the longest rising one that ends at i in the reversed list. The top person is in both numbers, so subtract one. In the example, 4, 6, 8, 7, 3 stay.

### Key points

- State: the best subsequence that ends exactly at i. The answer is the maximum over all ends.
- The O(n log n) method keeps the smallest possible end for each length and uses binary search.
- `tails` gives the length and not the subsequence.
- Two conditions, as with envelopes: sort by one, and take the longest rising sequence of the other.

### Questions

Question: Why is the list of tails always sorted?
Answer: A rising sequence of length L + 1 contains one of length L that ends at a smaller value. So the smallest possible end for L is smaller than the smallest possible end for L + 1. Replacing the first tail that is not smaller than the item keeps this order.

Question: What does the list of tails contain at the end, and what is it good for?
Answer: Entry L holds the smallest value that can end a rising subsequence of length L + 1. Its length is the answer. The values themselves can come from different subsequences, so to return a real one you must also store positions and predecessors.

Question: Why do you sort envelopes with equal width by falling height?
Answer: Envelopes with the same width cannot be nested. With falling heights, at most one of them can appear in a rising subsequence of heights. With rising heights, several of them would wrongly be counted.

Question: The interviewer says that n is 100,000. What do you change compared with the simple table?
Answer: The O(n²) table would need about 5 * 10^9 comparisons. Use the list of the smallest ends with binary search, which takes O(n log n). If the sequence itself is needed, store the predecessor of each item.

## Comparing two texts
How similar are two texts? Which lines changed between two versions of a file? How many typing errors lie between a word and a dictionary entry? All these questions use the same table. The state is a pair of positions: `dp[i][j]` is the answer for the first i letters of a and the first j letters of b. That is a table with (n + 1) * (m + 1) entries.

### Longest common subsequence

Find the longest text that is a subsequence of both. Look at the last letters of both beginnings.

- If they are equal, use both: `dp[i - 1][j - 1] + 1`.
- If not, at least one of them is not used: the better of `dp[i - 1][j]` and `dp[i][j - 1]`.

```python
def common(a, b):
    dp = [[0] * (len(b) + 1) for _ in range(len(a) + 1)]
    for i, x in enumerate(a, 1):
        for j, y in enumerate(b, 1):
            if x == y:
                dp[i][j] = dp[i - 1][j - 1] + 1
            else:
                dp[i][j] = max(dp[i - 1][j], dp[i][j - 1])
    for row in dp:
        print(*row)
    i, j, letters = len(a), len(b), []
    while i and j:
        if a[i - 1] == b[j - 1]:
            letters.append(a[i - 1])
            i, j = i - 1, j - 1
        elif dp[i - 1][j] >= dp[i][j - 1]:
            i -= 1
        else:
            j -= 1
    return "".join(reversed(letters))


print(common("table", "cabel"))
```

Output:
```text
0 0 0 0 0 0
0 0 0 0 0 0
0 0 1 1 1 1
0 0 1 2 2 2
0 0 1 2 2 3
0 0 1 2 3 3
abl
```

The first row and column are 0, because an empty text has nothing in common with any other. The walk back from the last corner repeats the decisions: a diagonal step for each common letter, otherwise a step to the neighbor with the larger value. Tools that show the difference between two files are built on this idea with lines instead of letters: lines that are not in the common part were deleted or added.

### Edit distance

The **edit distance** is the fewest single letter changes that turn a into b: insert, delete or replace a letter. Again, look at the end of both beginnings.

| Last step | Cost |
|---|---|
| letters are equal, nothing to do | `dp[i - 1][j - 1]` |
| replace the letter of a | `dp[i - 1][j - 1] + 1` |
| delete the letter of a | `dp[i - 1][j] + 1` |
| insert the letter of b | `dp[i][j - 1] + 1` |

To turn i letters into an empty text you need i deletions, so the first column is 0, 1, 2 and so on, and the first row is the same for insertions.

```python
def edit_distance(a, b):
    row = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        diagonal, row[0] = row[0], i
        for j, y in enumerate(b, 1):
            above = row[j]
            if x == y:
                row[j] = diagonal
            else:
                row[j] = 1 + min(diagonal, above, row[j - 1])
            diagonal = above
    return row[-1]


print(edit_distance("kitten", "sitting"), edit_distance("", "abc"))
```

Output:
```text
3 3
```

This version keeps one row. `above` is the old value in this column, and `diagonal` is the old value of the column before it. Time is O(n * m) and memory O(m). Make b the shorter text to save memory, since the distance is the same in both directions. If you need the list of changes, keep the full table and walk back.

If you only need to know whether the distance is at most k, compute only the cells near the main diagonal, at most k away from it. That costs O(n * k).

### Count and match

Not every task on two texts looks for a maximum. The state stays, and the rule changes.

**In how many ways does b appear in a as a subsequence?** Either do not use the last letter of a, or, if the letters are equal, match them.

```python
def ways_to_find(a, b):
    ways = [1] + [0] * len(b)
    for x in a:
        for j in range(len(b), 0, -1):
            if x == b[j - 1]:
                ways[j] += ways[j - 1]
    return ways[-1]


print(ways_to_find("rabbbit", "rabbit"), ways_to_find("aaa", "aa"))
```

Output:
```text
3 3
```

The inner loop goes down for the same reason as in the knapsack: each letter of a may be used only once.

**Does a text match a pattern with wildcards?** Let `?` stand for exactly one letter and `*` for any number of letters. `dp[i][j]` says whether the first i letters match the first j signs. For `*`, either it stands for nothing, `dp[i][j - 1]`, or it takes one more letter, `dp[i - 1][j]`.

### How to recognize it

You have two sequences, the task is about aligning them in order, and lengths are up to a few thousand. Look at the last items of both and ask what can happen to them. If the texts are 100,000 letters long, O(n * m) is too slow, and there must be some special structure to use.

A single text can be compared with itself. The longest palindrome that is a subsequence of a text is the longest common subsequence of the text and its reverse.

### The usual mistakes

- Index shift: `dp[i][j]` is about the letters `a[i - 1]` and `b[j - 1]`.
- Leaving the first row and column at 0 in the edit distance.
- Common **substring** instead of subsequence. For a substring, unequal letters give 0, and the answer is the maximum over the whole table.

### Exercise

Write `matches(text, pattern)` for the wildcards `?` and `*` as described above. `matches("report7", "rep*?")` is True, and `matches("ab", "?")` is False.

### Solution

```python
def matches(text, pattern):
    row = [True] + [False] * len(pattern)
    for j, sign in enumerate(pattern, 1):
        row[j] = row[j - 1] and sign == "*"
    for letter in text:
        new = [False] * (len(pattern) + 1)
        for j, sign in enumerate(pattern, 1):
            if sign == "*":
                new[j] = new[j - 1] or row[j]
            else:
                new[j] = row[j - 1] and sign in ("?", letter)
        row = new
    return row[-1]


print(matches("report7", "rep*?"), matches("ab", "?"), matches("", "*"))
```

Output:
```text
True False True
```

The first loop handles the empty text, which matches only a pattern of stars. `new[0]` stays False, because a text with letters cannot match an empty pattern.

### Key points

- State: the first i items of one sequence and the first j of the other.
- Compare the last items: use both, or drop one of them.
- Edit distance takes the minimum of replace, delete and insert, and its borders are 0, 1, 2 and so on.
- One row is enough for the value, and the full table is needed for the path.
- A subsequence may have gaps, and a substring may not.

### Questions

Question: Explain the recurrence of the longest common subsequence.
Answer: Look at the last letters of both beginnings. If they are equal, they can be matched, so the value is one more than for both beginnings without them. Otherwise one of the two letters is not used, so take the better result without the one or without the other.

Question: How would you implement a tool that shows which lines were added and removed between two files?
Answer: Compute the longest common subsequence of the two lists of lines and walk back through the table. Lines on the common path are unchanged, lines only in the old file are removed, and lines only in the new file are added. For large files, cut off the equal beginning and end first.

Question: Why does the first column of the edit distance table hold 0, 1, 2 and so on?
Answer: It is the distance from the first i letters of a to an empty text, and that needs i deletions. The first row holds the insertions that build the first j letters of b from nothing.

Question: How much memory does the edit distance need?
Answer: O(min(n, m)) for the value, because each row depends only on the row before it. To return the actual changes you need the whole table with O(n * m) entries, or a divide and conquer method that recomputes parts of it.

## Interval dynamic programming
Some problems ask about a stretch of a list, and the answer for a long stretch comes from shorter stretches inside it. The state is a pair (left, right), and `dp[left][right]` is the answer for that part alone. This is **interval DP**.

### How to recognize it

- You remove items from both ends, or combine neighbors until one is left.
- The order of the operations changes the cost.
- The length is small, a few hundred, because the cost is often O(n³).

### The order of work

Short intervals must be ready before long ones. So the outer loop runs over the **length**. A loop with left going down and right going up works too, because `dp[left][right]` needs only intervals with a larger left or a smaller right. A normal double loop with left going up is wrong, and this is the main source of bugs. If you are unsure, use recursion with a cache.

### Work from the ends

The longest palindrome that is a subsequence of a text: if the two outer letters are equal, both belong to it. If not, drop one of them.

```python
def longest_mirror(text):
    n = len(text)
    dp = [[0] * n for _ in range(n)]
    for left in range(n - 1, -1, -1):
        dp[left][left] = 1
        for right in range(left + 1, n):
            if text[left] == text[right]:
                dp[left][right] = dp[left + 1][right - 1] + 2
            else:
                dp[left][right] = max(dp[left + 1][right], dp[left][right - 1])
        print(text[left], dp[left])
    return dp[0][n - 1]


print(longest_mirror("abdba"), longest_mirror("aebcab"))
```

Output:
```text
a [0, 0, 0, 0, 1]
b [0, 0, 0, 1, 1]
d [0, 0, 1, 1, 1]
b [0, 1, 1, 3, 3]
a [1, 1, 1, 3, 5]
b [0, 0, 0, 0, 0, 1]
a [0, 0, 0, 0, 1, 1]
c [0, 0, 0, 1, 1, 1]
b [0, 0, 1, 1, 1, 3]
e [0, 1, 1, 1, 1, 3]
a [1, 1, 1, 1, 3, 3]
5 3
```

For two equal neighbors, `dp[left + 1][right - 1]` is an entry with left > right, which stands for the empty text and is 0. The fewest letters that you must insert to make the text a palindrome is n minus this value.

For the longest palindrome **without gaps**, you do not need a table. Every palindrome has a middle, which is a letter or a gap between two letters. Go outward from each of the 2n - 1 middles while the letters are equal. That is O(n²) time and O(1) memory.

### Split somewhere in the middle

You multiply several matrices. The result does not depend on how you group them, but the work does. Multiplying a matrix with p rows and q columns by one with q rows and r columns takes p * q * r multiplications. Somewhere there is a last multiplication, and it splits the row of matrices into a left and a right part. Try every split.

```python
def cheapest_product(sizes):
    n = len(sizes) - 1
    cost = [[0] * n for _ in range(n)]
    for length in range(2, n + 1):
        for left in range(n - length + 1):
            right = left + length - 1
            cost[left][right] = min(
                cost[left][k] + cost[k + 1][right]
                + sizes[left] * sizes[k + 1] * sizes[right + 1]
                for k in range(left, right)
            )
    return cost[0][n - 1]


print(cheapest_product([10, 30, 5, 60]), cheapest_product([40, 20, 30, 10, 30]))
```

Output:
```text
4500 26000
```

Matrix i has `sizes[i]` rows and `sizes[i + 1]` columns. For the first call, grouping the first two matrices costs 10 * 30 * 5 + 10 * 5 * 60 = 4500. The other grouping costs 27000. There are O(n²) intervals with up to n splits, so the time is O(n³).

### Think about the last action, not the first

Balloons in a row have numbers. If you burst balloon i, you get the product of its number and the numbers of its two current neighbors, where a missing neighbor counts as 1. Then its neighbors become neighbors of each other. What is the largest total?

If you choose the **first** balloon to burst, the two sides are not independent, because they touch afterwards. Choose the **last** one instead. When balloon k is the last one in the open interval between left and right, everything else inside is gone. So its neighbors are exactly left and right. And until then, k separated the two sides, so they are independent.

```python
from functools import cache


def most_points(numbers):
    row = [1, *numbers, 1]

    @cache
    def best(left, right):
        return max(
            (
                best(left, k) + row[left] * row[k] * row[right] + best(k, right)
                for k in range(left + 1, right)
            ),
            default=0,
        )

    return best(0, len(row) - 1)


print(most_points([3, 1, 5, 8]))
```

Output:
```text
167
```

The borders left and right are not burst themselves, so the interval is open, and the two extra ones at the ends serve as the first borders. When an interval DP does not seem to split into independent parts, ask for the last action. This question solves many of these problems.

### Two players at the ends

Two players take turns and remove a number from either end of a row. Both play perfectly. Does the first player win? Let `dp[left][right]` be the points of the player to move minus the points of the other. If you take an end, the other player is then to move on the rest, with their own difference. So the value is `max(row[left] - dp[left + 1][right], row[right] - dp[left][right - 1])`. The minus sign handles both players with one table.

### Exercise

A stick of length `n` must be cut at given positions. Each cut costs the length of the piece that you cut. Write `cheapest_cuts(n, cuts)`. `cheapest_cuts(7, [1, 3, 4, 5])` returns 16. What are the borders of an interval?

### Solution

```python
from functools import cache


def cheapest_cuts(n, cuts):
    marks = sorted([0, *cuts, n])

    @cache
    def cost(left, right):
        if right - left < 2:
            return 0
        inside = range(left + 1, right)
        best = min(cost(left, k) + cost(k, right) for k in inside)
        return best + marks[right] - marks[left]

    return cost(0, len(marks) - 1)


print(cheapest_cuts(7, [1, 3, 4, 5]), cheapest_cuts(5, []))
```

Output:
```text
16 0
```

An interval lies between two marks. The first cut in a piece costs its whole length, wherever it is, and then leaves two independent pieces. Here the first action splits the problem cleanly, unlike with the balloons.

### Key points

- State: a stretch from left to right. Fill the table by rising length.
- From the ends: compare or remove the outer items. In the middle: try every split.
- If the parts are not independent, choose the last action and not the first.
- The cost is usually O(n²) states times up to n splits.
- For two players, store the difference in points and subtract the rest.

### Questions

Question: In which order do you fill an interval DP table, and why?
Answer: By rising length, because the answer for an interval uses shorter intervals inside it. Equivalent orders are left from high to low with right from low to high. A loop with left from low to high would read entries that are not computed yet.

Question: Why does the balloon problem choose the last balloon and not the first?
Answer: After the first burst, the balloons on both sides become neighbors, so the two parts influence each other. If k is the last one in an interval, it separates the two sides until the end, and its neighbors at that time are the fixed borders. So the two parts are independent.

Question: How do you find the longest palindrome without gaps in a text?
Answer: Try each of the 2n - 1 possible middles, a letter or a gap, and go outward while both letters are equal. That takes O(n²) time and constant memory. A linear method exists, but it is rarely expected.

Question: How can one table describe a game of two players?
Answer: Store the best difference between the player to move and the opponent for each situation. After a move, the roles change, so the new value is the points taken minus the value of the remaining situation. The first player wins when the value of the full row is positive.

## Dynamic programming on trees
In a tree, every node is the root of its own **subtree**. The subtrees of its children do not overlap, so they are independent. That makes trees a perfect place for DP: the state is a node, and its value is computed from the values of its children. A DFS that returns a value does this in the right order, because the children finish before their parent.

### Return one thing, record another

The **diameter** of a tree is the longest path between any two nodes. The path has a highest node. There, it goes down into two different children. So at each node, the best path that bends here is the sum of the two deepest branches.

But the parent cannot use a path that bends. It can only extend one branch. So the function returns the depth of the deepest branch, and it records the best bend in an outer variable. This split between "what the parent can use" and "what may be the final answer" appears in most tree problems.

```python
def diameter(neighbors, root):
    longest = 0

    def depth(node, parent):
        nonlocal longest
        best = second = 0
        for child in neighbors[node]:
            if child == parent:
                continue
            down = depth(child, node) + 1
            if down > best:
                best, second = down, best
            elif down > second:
                second = down
        longest = max(longest, best + second)
        return best

    depth(root, None)
    return longest


tree = {"a": "b", "b": "acd", "c": "be", "d": "bf", "e": "c", "f": "d"}
print(diameter(tree, "a"))
```

Output:
```text
4
```

The longest path is e, c, b, d, f with 4 edges. It does not pass through the root a. "The answer must go through the root" is the classic wrong assumption here.

The same frame finds the largest path sum in a tree with negative numbers. A branch with a negative sum is worse than no branch, so use `max(0, branch)`.

### Several states per node

You choose nodes with values so that no two neighbors are chosen, and you want the largest sum. This is the house problem on a tree. For each node you need two values: the best sum of its subtree if the node is taken, and if it is not.

- Taken: its own value plus the "not taken" values of all children.
- Not taken: for each child the better of its two values.

```python
def best_guests(value, children, boss):
    def visit(person):
        taken, skipped = value[person], 0
        for child in children.get(person, []):
            child_taken, child_skipped = visit(child)
            taken += child_skipped
            skipped += max(child_taken, child_skipped)
        print(person, taken, skipped)
        return taken, skipped

    return max(visit(boss))


value = {"Ada": 10, "Bo": 7, "Cy": 8, "Di": 6, "Ed": 1}
print(best_guests(value, {"Ada": ["Bo", "Cy"], "Bo": ["Di", "Ed"]}, "Ada"))
```

Output:
```text
Di 6 0
Ed 1 0
Bo 7 7
Cy 8 0
Ada 17 15
17
```

Think of a party where nobody wants to meet the direct manager. The result can invite Bo and Cy for 15, or Ada, Di and Ed for 17. Each node is visited once, so the time is O(n), although the number of possible choices is exponential.

When one bit is not enough, use more states. To place the fewest cameras so that each node is watched, a node can have a camera, be watched by a child, or still need its parent. That makes three states.

### Knapsack on a tree

Sometimes the state has a number too: `dp[node][k]` is the best value with exactly k nodes from the subtree. To combine the children, add them one by one, and try every way to divide k between what you have so far and the new child. If each table is only as large as the subtree, the total is O(n²) and not O(n³), because each pair of nodes is combined only at their lowest common ancestor.

### An answer for every root

Suppose that you need, for every node, the sum of its distances to all other nodes. One DFS per node costs O(n²). With **rerooting** you need two passes. In the first pass, compute the size of each subtree and the answer for one root. In the second pass, move the root along an edge from a parent to a child. The nodes in the child's subtree come one step closer, and all other nodes move one step away:

`answer[child] = answer[parent] - size[child] + (n - size[child])`

```python
def distance_sums(n, edges):
    neighbors = [[] for _ in range(n)]
    for a, b in edges:
        neighbors[a].append(b)
        neighbors[b].append(a)
    parent, order = [-1] * n, [0]
    for node in order:
        for other in neighbors[node]:
            if other != parent[node]:
                parent[other] = node
                order.append(other)
    size, answer = [1] * n, [0] * n
    for node in reversed(order[1:]):
        size[parent[node]] += size[node]
        answer[0] += size[node]
    for node in order[1:]:
        answer[node] = answer[parent[node]] + n - 2 * size[node]
    return answer


print(distance_sums(5, [(0, 1), (0, 2), (2, 3), (2, 4)]))
```

Output:
```text
[6, 9, 5, 8, 8]
```

This version works without recursion. `order` grows while the loop reads it, so it lists parents before children. Reading it backwards gives children before parents. The first answer is the sum of all subtree sizes except that of the root, because each node adds one step for every node below it, itself included.

### Usual mistakes

- Returning the bent path to the parent.
- Forgetting to skip the parent in an undirected tree, which gives endless recursion.
- Recursion on a tree that is one long chain. Use an order list as above.
- Computing the subtree again for each state. Return all states at once as a tuple.

### Exercise

Each node of a tree has a letter. Find the longest path on which no two neighboring nodes have the same letter. Count the nodes. The input is a list of parents, with -1 for the root at position 0, and a text of letters. `longest_varied([-1, 0, 0, 1, 1, 2], "abacbe")` returns 3.

### Solution

```python
def longest_varied(parents, letters):
    n = len(parents)
    children = [[] for _ in range(n)]
    for node in range(1, n):
        children[parents[node]].append(node)
    order = [0]
    for node in order:
        order.extend(children[node])
    down, best = [1] * n, 1
    for node in reversed(order):
        branches = sorted(
            (down[c] for c in children[node] if letters[c] != letters[node]),
            reverse=True,
        )
        best = max(best, 1 + sum(branches[:2]))
        down[node] = 1 + sum(branches[:1])
    return best


print(longest_varied([-1, 0, 0, 1, 1, 2], "abacbe"))
```

Output:
```text
3
```

It is the diameter with a filter: a branch counts only if the child has a different letter. The children with equal letters are still processed, because the best path may lie entirely below them.

### Key points

- The state is a node, and a DFS computes children before parents.
- Return what the parent can extend, and record what may be the final answer.
- Use several values per node, such as taken and not taken, and return them together.
- Rerooting gives an answer for every root in O(n) with two passes.
- Long chains need a loop over an order list instead of recursion.

### Questions

Question: Why does the diameter function return a different value from the one it records?
Answer: A parent can only extend a single branch, so the function returns the deepest branch. The longest path may bend at the node and use two branches, so their sum is recorded as a candidate for the answer. Returning the sum would build paths that visit a node twice.

Question: How do you choose nodes of a tree with the largest total value so that no two are neighbors?
Answer: For each node compute two values: the best with the node, which adds the values without each child, and the best without it, which adds the larger value of each child. A single DFS returns both, and the answer is the larger value at the root. The time is O(n).

Question: What is rerooting good for?
Answer: It gives a result for every node as the root, such as the sum of distances, without running a separate search from each. After one pass for a fixed root, a second pass updates the result along each edge in O(1). The total is O(n) instead of O(n²).

Question: Why is choosing independent nodes easy on trees but hard on general graphs?
Answer: In a tree the subtrees of the children share no nodes and no edges, so they can be solved separately. In a general graph the parts are connected in many ways, and the state would need to know the choice for many nodes. The general problem is NP-hard.

## Bitmask and digit dynamic programming
Sometimes the state must say **which** items are already used, not only how many. With up to about 20 items, a set fits into one whole number, a **bitmask**: bit i is 1 when item i is in the set. A number is a small key and a list index, so a table over all 2^n sets is simple.

| Operation on the set | Code |
|---|---|
| is item i in the set | `mask >> i & 1` |
| add item i | `mask \| 1 << i` |
| remove item i | `mask & ~(1 << i)` |
| all n items | `(1 << n) - 1` |
| number of items | `mask.bit_count()` |

Adding an item always gives a larger number. So a loop over the masks from 0 upward visits smaller sets before the sets that contain them. The order of work is free.

### Assign tasks to people

Each person gets one task, and `cost[p][t]` is what person p charges for task t. Trying all orders costs n!. But if the first 3 people are done, the only important fact is which tasks are taken, not who has which. And the number of taken tasks tells you which person is next.

```python
def cheapest_plan(cost):
    n = len(cost)
    best = [float("inf")] * (1 << n)
    best[0] = 0
    for mask in range(1 << n):
        person = mask.bit_count()
        for task in range(n):
            if not mask >> task & 1:
                new = mask | 1 << task
                best[new] = min(best[new], best[mask] + cost[person][task])
    return best[-1]


print(cheapest_plan([[9, 2, 7], [6, 4, 3], [5, 8, 1]]))
```

Output:
```text
9
```

The cost is O(2^n * n): for 15 items about 500,000 steps, compared with more than 10^12 orders. For the last mask, all tasks are taken, so the inner loop never reads a person that does not exist. For large n, this special problem has a polynomial method, the Hungarian algorithm.

### Visit every place once

A driver starts at place 0, visits every place once and returns. This is the famous **traveling salesman problem**. For a partial tour you need two facts: which places were visited, and where you are now. So `best[mask][last]` is the shortest way that starts at 0, visits exactly the places in the mask, and ends at `last`.

```python
def shortest_tour(distance):
    n = len(distance)
    inf = float("inf")
    best = [[inf] * n for _ in range(1 << n)]
    best[1][0] = 0
    for mask in range(1 << n):
        for last in range(n):
            if best[mask][last] == inf:
                continue
            for other in range(n):
                if not mask >> other & 1:
                    way = best[mask][last] + distance[last][other]
                    new = mask | 1 << other
                    best[new][other] = min(best[new][other], way)
    return min(best[-1][last] + distance[last][0] for last in range(n))


roads = [[0, 4, 1, 9], [4, 0, 6, 2], [1, 6, 0, 3], [9, 2, 3, 0]]
print(shortest_tour(roads))
```

Output:
```text
10
```

The best tour is 0, 2, 3, 1, 0 with 1 + 3 + 2 + 4. The time is O(2^n * n²), which works for about 15 to 20 places. "Visit all nodes", "join all pieces with the largest overlap" and "arrange items where the cost depends on neighbors" use the same state.

### Walk through all parts of a set

Split people into teams, where each possible team has a value. The best split of a set is the best over its first team plus the best split of the rest. So you need all subsets of a mask. This loop visits them without missing any:

```python
def subsets_of(mask):
    part = mask
    while part:
        yield part
        part = (part - 1) & mask


print([format(part, "03b") for part in subsets_of(0b101)])
print(sum(1 for mask in range(1 << 4) for _ in subsets_of(mask)))
```

Output:
```text
['101', '100', '001']
65
```

Subtracting 1 changes the lowest set bit to 0 and all bits below it to 1. The `&` keeps only the bits of the mask. Over all masks this gives about 3^n steps, not 4^n: each item is outside the mask, in the mask but not in the part, or in both. The second line shows 3^4 - 2^4 = 65, because the empty part is not listed.

### Digit DP

How many numbers from 0 to N have no digit 4? For N up to 10^18, you cannot test them all. Build the number digit by digit from the left. The state is the position, plus the facts that you need. One fact is always needed: is the number so far equal to the beginning of N (**tight**)? If it is, the next digit is limited by the digit of N. If it is already smaller, every digit is allowed.

```python
from functools import cache


def without_four(limit):
    digits = str(limit)

    @cache
    def count(position, tight):
        if position == len(digits):
            return 1
        top = int(digits[position]) if tight else 9
        return sum(
            count(position + 1, tight and digit == top)
            for digit in range(top + 1)
            if digit != 4
        )

    return count(0, True)


print(without_four(50), without_four(10**18))
```

Output:
```text
37 150094635296999122
```

There are only 19 * 2 states with up to 10 choices each. Other facts, such as the digit sum so far, the last digit or a remainder, are added to the state in the same way. To count in a range from A to B, compute count(B) - count(A - 1).

### Exercise

Can a list of numbers be divided into `groups` groups with equal sums? All numbers are positive, and there are at most 16. Write `equal_groups(numbers, groups)` with a bitmask. `equal_groups([4, 3, 2, 3, 5, 2, 1], 4)` is True. Hint: fill one group after the other. What do you know about the open group if you know the mask?

### Solution

```python
def equal_groups(numbers, groups):
    goal, rest = divmod(sum(numbers), groups)
    if rest or max(numbers) > goal:
        return False
    n = len(numbers)
    filled = [None] * (1 << n)
    filled[0] = 0
    for mask in range(1 << n):
        if filled[mask] is None:
            continue
        for i, number in enumerate(numbers):
            if not mask >> i & 1 and filled[mask] + number <= goal:
                filled[mask | 1 << i] = (filled[mask] + number) % goal
    return filled[-1] is not None


print(equal_groups([4, 3, 2, 3, 5, 2, 1], 4), equal_groups([1, 2, 3, 4], 3))
```

Output:
```text
True False
```

The mask fixes the total of all used numbers, so the amount in the open group is that total modulo the goal. So one value per mask is enough. The entry is None when the set cannot be placed without passing the border of a group. The time is O(2^n * n).

### Key points

- Use a bitmask when the state is a set of at most about 20 items.
- Masks in rising order visit every subset before the sets that contain it.
- Assignment: O(2^n * n). A tour also needs the last place: O(2^n * n²).
- `part = (part - 1) & mask` lists all parts of a set, about 3^n steps over all masks.
- Digit DP counts numbers up to N with the state (position, tight, extra facts).

### Questions

Question: How do you recognize a bitmask DP from the limits of a problem?
Answer: One number is very small, about 20 or less, and the task asks for the best order, assignment or cover of these items. All orders would be too many, but 2^n sets are fine. The value for a set must not depend on the order in which it was filled.

Question: What is the state in the traveling salesman DP, and why do you need both parts?
Answer: The set of visited places and the current place. The set decides where you may still go, and the current place decides what the next step costs. The order of the earlier places does not matter, which reduces n! orders to 2^n * n states.

Question: What does the word tight mean in a digit DP?
Answer: The digits chosen so far are equal to the beginning of the limit. Then the next digit may not be larger than the digit of the limit. As soon as one digit is smaller, all following digits are free, and many numbers share the same state.

Question: You need the best split of 16 people into teams, where any team has a known score. What is the cost?
Answer: For each set of people, try every subset as one team and add the best split of the rest. That is about 3^16, or 43 million steps. Fixing that the first team contains the lowest numbered person saves a good part of it.
