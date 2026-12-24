---
title: Two pointers and sliding windows
level: intermediate
---

## Two pointers from both ends
Many problems about a list ask for a pair of positions: two numbers with a given sum, two walls that hold the most water, a text that reads the same from both sides. Trying all pairs costs O(n²). The **two pointers** pattern replaces the inner loop with a decision. Put one pointer at each end. In every step, find a reason why one of the two end items can never be part of a better answer, and move that pointer. Each step removes one item, so there are at most n steps.

### How to recognize it

- The list is sorted, or you may sort it without losing anything.
- You look for a pair or a triple with a sum, or for two borders.
- Moving the left pointer changes the value in one direction, and moving the right pointer changes it in the other.

### Pair with a sum in a sorted list

If the sum of both ends is too small, the left item is useless: it was already paired with the largest item that is left. So move left. If the sum is too large, the right item is useless for the same reason.

```python
def pair_in_sorted(numbers, target):
    left, right = 0, len(numbers) - 1
    while left < right:
        total = numbers[left] + numbers[right]
        print(numbers[left], "+", numbers[right], "=", total)
        if total == target:
            return left, right
        if total < target:
            left += 1
        else:
            right -= 1
    return None


print(pair_in_sorted([1, 3, 4, 6, 8, 11], 10))
```

Output:
```text
1 + 11 = 12
1 + 8 = 9
3 + 8 = 11
3 + 6 = 9
4 + 6 = 10
(2, 3)
```

This needs O(n) time and O(1) memory. The hash map solution from the first chapter works on unsorted lists, but needs O(n) memory and returns positions of the original list. If you sort first, the positions change, so sort pairs of (value, position) when you need them.

### Three numbers with sum zero

Fix the first number, and the rest is a pair problem with target `-first`. That gives O(n²) for all triples, instead of O(n³). The hard part is to report each triple only once. After sorting, equal numbers are neighbors, so skip a number that equals the one before it.

```python
def zero_triples(numbers):
    numbers = sorted(numbers)
    found = []
    for i, first in enumerate(numbers):
        if first > 0:
            break
        if i > 0 and first == numbers[i - 1]:
            continue
        left, right = i + 1, len(numbers) - 1
        while left < right:
            total = first + numbers[left] + numbers[right]
            if total == 0:
                found.append((first, numbers[left], numbers[right]))
                left += 1
                while left < right and numbers[left] == numbers[left - 1]:
                    left += 1
            elif total < 0:
                left += 1
            else:
                right -= 1
    return found


print(zero_triples([-1, 0, 1, 2, -1, -4, 2]))
```

Output:
```text
[(-4, 2, 2), (-1, -1, 2), (-1, 0, 1)]
```

If the smallest of three numbers is positive, the sum cannot be zero, so the loop can stop there. After a hit, only the left side skips equal values. The right side then no longer fits and moves by itself.

### The largest container

`heights` gives vertical walls at positions 0, 1, 2 and so on. Choose two walls that hold the most water between them. The area is the distance times the lower wall. Start with the widest pair. Which wall can you drop? The lower one: every other partner for it is closer, and the water level can never rise above it. So all other pairs with this wall are worse.

```python
def most_water(heights):
    left, right = 0, len(heights) - 1
    best = 0
    while left < right:
        level = min(heights[left], heights[right])
        best = max(best, level * (right - left))
        if heights[left] < heights[right]:
            left += 1
        else:
            right -= 1
    return best


print(most_water([2, 7, 4, 3, 6, 1]))
```

Output:
```text
18
```

Moving the higher wall would be a mistake, because the area can then only get smaller: less width, and a level that is still limited by the lower wall.

### Rain between walls

A harder relative: how much rain stays on all the walls together after a storm? Above position i the water reaches the smaller of two values: the highest wall to the left and the highest wall to the right. Keep both maximums as the pointers move inward. If the left maximum is the smaller one, the level at the left pointer is known, no matter what lies between.

```python
def rain(heights):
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


print(rain([3, 0, 2, 0, 4, 1, 2]))
```

Output:
```text
8
```

The amounts are 3, 1 and 3 between the first walls, and 1 near the end. The simple version computes both maximums for each position in two extra lists, which costs O(n) memory. Present that one first and then remove the lists.

### The usual mistakes

- Using the pattern on an unsorted list. The reason for moving a pointer is then missing.
- `left <= right` when a pair needs two different items. That would pair an item with itself.
- Skipping duplicates before the first use of a value, which loses triples such as (-1, -1, 2).

### Exercise

A text is almost a palindrome if it reads the same from both sides after removing at most one letter. Write `almost_palindrome(text)`. For "abcda" the result is False. For "abcba" and "abcbxa" it is True.

### Solution

```python
def almost_palindrome(text):
    left, right = 0, len(text) - 1
    while left < right and text[left] == text[right]:
        left += 1
        right -= 1
    without_left = text[left + 1 : right + 1]
    without_right = text[left:right]
    return any(part == part[::-1] for part in (without_left, without_right))


for word in ("abcda", "abcba", "abcbxa"):
    print(word, almost_palindrome(word))
```

Output:
```text
abcda False
abcba True
abcbxa True
```

Equal outer letters never need to be removed. At the first pair that differs, one of the two must go, so there are only two texts to check. The total is O(n).

### Key points

- Each step proves that one end item cannot be in a better answer and drops it, so O(n) steps are enough.
- For a pair sum in a sorted list, move left when the sum is too small and right when it is too large.
- For triples, fix one number and use two pointers for the rest: O(n²).
- For the container, drop the lower wall.
- Skip equal neighbors after sorting to avoid duplicate results.

### Questions

Question: Why is it safe to move the left pointer when the sum is too small?
Answer: The left item was just paired with the largest item that is still in the range, and even that sum was too small. So no partner in the range can reach the target with it, and it can be dropped.

Question: Compare the hash map and the two pointer solution for finding a pair with a given sum.
Answer: The hash map works on unsorted data in O(n) time with O(n) memory. Two pointers need sorted data and then use O(n) time and O(1) memory. If you must sort first, that costs O(n log n) and changes the positions.

Question: In the container problem, what goes wrong if you move the higher wall?
Answer: The level is limited by the lower wall, and the width shrinks, so the area cannot grow with that lower wall still in place. You might skip the best pair, because you throw away a high wall that could be part of it.

Question: Can three numbers with a given sum be found faster than O(n²)?
Answer: No method is known that is faster by a real power of n in the general case, so O(n²) is the expected answer. The sorted version with two pointers reaches it with O(1) extra memory apart from the sort.

## Pointers that move in the same direction
In the last lesson the pointers met in the middle. In this pattern both start at the front and move forward, with different jobs or at different speeds. It solves two groups of problems: changing a list in place, and finding structure in a chain, such as its middle or a cycle.

### A read pointer and a write pointer

You must remove items from a list without a second list. Deleting them one by one with `del` costs O(n) each, because the rest of the list shifts. Instead, let one pointer read every item, and let a second one mark where the next kept item goes.

```python
def keep_distinct(items):
    write = 0
    for read in range(len(items)):
        if write == 0 or items[read] != items[write - 1]:
            items[write] = items[read]
            write += 1
    return write


numbers = [1, 1, 2, 3, 3, 3, 8]
length = keep_distinct(numbers)
print(numbers[:length])
```

Output:
```text
[1, 2, 3, 8]
```

The invariant: positions before `write` hold the finished result, and `write` never passes `read`, so nothing is overwritten before it was read. The input must be sorted here, so that equal items are neighbors. The same frame moves all zeros to the end, keeps at most two copies of each value (compare with `items[write - 2]`), or removes a given value. Only the condition changes.

### Three groups in one pass

A list holds only the values 0, 1 and 2, and you want them sorted in one pass. Use three pointers. Everything before `low` is 0, everything after `high` is 2, and everything from `low` to `i` is 1. This is the partition with three groups that you saw in quicksort.

```python
def sort_colors(items):
    low, i, high = 0, 0, len(items) - 1
    while i <= high:
        if items[i] == 0:
            items[low], items[i] = items[i], items[low]
            low += 1
            i += 1
        elif items[i] == 2:
            items[high], items[i] = items[i], items[high]
            high -= 1
        else:
            i += 1


colors = [2, 0, 1, 2, 1, 0]
sort_colors(colors)
print(colors)
```

Output:
```text
[0, 0, 1, 1, 2, 2]
```

After a swap with `low` you may move i, because the item that came back is a 1 that was already checked. After a swap with `high` you may not, because that item is new.

### One pointer per list

When two sorted lists are compared, give each its own pointer. Is `short` hidden in `long` as a subsequence, which means in the same order but maybe with gaps? Walk through `long`, and move the pointer of `short` on each match. Taking the earliest match is always safe, because it leaves the most text for the rest. The same walk finds common items of two sorted lists: move the pointer at the smaller item.

### Fast and slow pointers

Now think of a chain in which each item points to the next one, such as a linked list. You do not know its length. Send out two pointers. The slow one makes one step, the fast one makes two.

- When the fast one reaches the end, the slow one is in the middle.
- If the chain has a cycle, the fast pointer never ends. Both are in the cycle at some time, and then the distance between them shrinks by one in each step. So they must meet.

To find where the cycle begins, put a new pointer at the start after the meeting. Move it and the slow one step by step. They meet at the first item of the cycle. Here is why. Let the way to the cycle have length a, let the meeting point be b steps into the cycle, and let the cycle have length c. The slow pointer made a + b steps, the fast one 2(a + b), and the difference a + b is a multiple of c. So a more steps from the meeting point bring you to b + a, a full number of rounds, which is the start of the cycle.

```python
def cycle_start(following, first):
    slow = fast = first
    while True:
        if fast is None or following[fast] is None:
            return None
        slow = following[slow]
        fast = following[following[fast]]
        if slow == fast:
            break
    slow = first
    while slow != fast:
        slow, fast = following[slow], following[fast]
    return slow


print(cycle_start({"A": "B", "B": "C", "C": "D", "D": "B"}, "A"))
print(cycle_start({"A": "B", "B": "C", "C": None}, "A"))
```

Output:
```text
B
None
```

A set of visited items also finds the cycle, in O(n) memory. Two pointers need O(1).

### A hidden chain: the repeated number

A list has n + 1 numbers, each between 1 and n. So at least one number repeats. Find it without changing the list and without extra memory. Read the list as a chain: from position i go to position `items[i]`. Two positions with the same number lead to the same place, so that place is the start of a cycle.

```python
def repeated_number(items):
    slow = fast = 0
    while True:
        slow = items[slow]
        fast = items[items[fast]]
        if slow == fast:
            break
    slow = 0
    while slow != fast:
        slow, fast = items[slow], items[fast]
    return slow


print(repeated_number([3, 1, 4, 2, 4, 5]))
```

Output:
```text
4
```

Position 0 is never the target of a jump, because no number is 0, so the walk starts outside the cycle. This is why the method works.

### The usual mistakes

- Checking `slow == fast` before the first step, when both are at the start.
- Using the fast pointer without checking that its next item exists.
- Forgetting that the caller must cut the list to the returned length.

### Exercise

Write `move_zeros(items)`, which moves all zeros to the end in place and keeps the order of the other items. `[0, 4, 0, 7, 1]` becomes `[4, 7, 1, 0, 0]`.

### Solution

```python
def move_zeros(items):
    write = 0
    for read in range(len(items)):
        if items[read] != 0:
            items[write], items[read] = items[read], items[write]
            write += 1


items = [0, 4, 0, 7, 1]
move_zeros(items)
print(items)
```

Output:
```text
[4, 7, 1, 0, 0]
```

The swap puts a zero at the read position whenever there is a gap, so no second pass is needed to fill the end. If there is no zero yet, both pointers are equal, and the swap changes nothing.

### Key points

- Read and write pointers change a list in place in O(n), and `write` never passes `read`.
- In the three group partition, do not move i after a swap with the back.
- A fast pointer with two steps finds the middle and detects a cycle with O(1) memory.
- After the meeting, a new pointer from the start meets the other one at the first item of the cycle.

### Questions

Question: Why do a fast and a slow pointer always meet when there is a cycle?
Answer: Once both are inside the cycle, the fast one gains one position per step. So the distance from the fast to the slow pointer shrinks by one each time and must reach zero. It cannot jump over the slow one.

Question: How do you remove all items with a given value from a list in O(n) time and O(1) extra memory?
Answer: Read each item with one pointer, and copy it to the write position if it should stay. The write position moves only when an item is kept. At the end, the first `write` items are the result, and you cut off the rest.

Question: Why is it wrong to move i after swapping with the high pointer in the three group partition?
Answer: The item that comes from the back has not been looked at. It can be a 0 that must go to the front. The item that comes from the low pointer is always a 1 or the item itself, so there i may move.

Question: How can you detect a cycle in a linked list, and what are the trade-offs?
Answer: Store visited nodes in a set, which is simple and needs O(n) memory, or use a fast and a slow pointer with O(1) memory. The pointer method also finds the start of the cycle with a second phase.

## Sliding windows for longest and fixed length
A **window** is a part of a list without gaps, from a left to a right position. Many tasks ask for the best window: the longest text part without a repeated letter, or the largest sum of k neighboring numbers. Checking every window from scratch costs O(n²) or O(n³). A **sliding window** reuses the work: when it moves by one, only one item comes in and one item goes out.

### How to recognize it

- The answer is a part without gaps. A **subarray** or **substring** has no gaps. A **subsequence** may have gaps and needs another method.
- You can update the state of the window cheaply when one item enters or leaves: a sum, a count, a dictionary of counts.
- When the window breaks the rule, making it shorter from the left can repair it.

### Fixed length

If the length k is given, add the new item and remove the one that falls out.

```python
def best_average(values, k):
    total = sum(values[:k])
    best = total
    for right in range(k, len(values)):
        total += values[right] - values[right - k]
        best = max(best, total)
    return best / k


print(best_average([4, 1, 7, 6, 2, 9], 3))
```

Output:
```text
5.666666666666667
```

The cost is O(n) instead of O(n * k). A classic problem of this kind: does `text` contain some order of the letters of `word`? Slide a window of the length of `word` and compare letter counts. Each move changes only two counts.

### The longest window that follows a rule

Now the length changes. Let the right end move forward one item at a time. When the window breaks the rule, move the left end forward until the rule holds again. After that, the window is the longest valid one that ends at `right`, so compare it with the best.

The template:

```text
left = 0
for each right:
    add the item at right to the state
    while the window breaks the rule:
        remove the item at left from the state
        left += 1
    best = max(best, right - left + 1)
```

Here it is for the longest part with at most k different letters:

```python
from collections import Counter


def longest_with_kinds(text, k):
    inside = Counter()
    left = best = 0
    for right, letter in enumerate(text):
        inside[letter] += 1
        while len(inside) > k:
            gone = text[left]
            inside[gone] -= 1
            if inside[gone] == 0:
                del inside[gone]
            left += 1
        print(text[left : right + 1])
        best = max(best, right - left + 1)
    return best


print(longest_with_kinds("aabacbb", 2))
```

Output:
```text
a
aa
aab
aaba
ac
cb
cbb
4
```

You must delete a letter when its count reaches zero. Otherwise `len(inside)` still counts it, and the window shrinks too much.

### Why it is linear and why it is correct

The code has a loop in a loop, but `left` only moves forward and never passes `right`. Over the whole run each pointer makes at most n moves, so there are at most 2n steps.

It is correct because of one property: if a window is valid, every shorter window inside it is valid too. So when the window from `left` to `right` breaks the rule, a longer one that starts further left breaks it as well. No start position that was dropped can become useful again.

This property fails for "the sum is at most 10" when numbers can be negative. A window that is too large may become fine when a negative number enters. For such tasks use prefix sums, which are the subject of the next chapter.

### Two well-known variants

**Longest part without a repeated letter.** The rule is that each count is at most 1. You can also store the last position of each letter and jump with the left end directly.

```python
def longest_unique(text):
    last_seen = {}
    left = best = 0
    for right, letter in enumerate(text):
        if last_seen.get(letter, -1) >= left:
            left = last_seen[letter] + 1
        last_seen[letter] = right
        best = max(best, right - left + 1)
    return best


print(longest_unique("abcadbe"), longest_unique("abba"))
```

Output:
```text
5 2
```

The check `>= left` matters. In "abba", the last a was seen at position 0, but the window starts at 2 by then. Without the check, `left` would jump back.

**Longest run of ones after k flips.** The rule is that the window holds at most k zeros. Turning "flip at most k zeros" into "contains at most k zeros" is the whole trick. In the same way, "replace at most k letters so that all are equal" becomes "window length minus the count of the most frequent letter is at most k".

```python
def longest_same(text, k):
    count = {}
    left = best = most = 0
    for right, letter in enumerate(text):
        count[letter] = count.get(letter, 0) + 1
        most = max(most, count[letter])
        while right - left + 1 - most > k:
            count[text[left]] -= 1
            left += 1
        best = max(best, right - left + 1)
    return best


print(longest_same("AABABBA", 1), longest_same("ABAB", 2))
```

Output:
```text
4 4
```

`most` is never lowered when letters leave. That is on purpose: the answer can only improve when some letter reaches a new highest count, so an old, too high value never creates a wrong best length.

### The usual mistakes

- Updating `best` before the window is valid again.
- Using the pattern for subsequences, or for sums with negative numbers.
- Building the substring in every step, which adds O(n) per step. Store positions and cut once at the end.

### Exercise

You pick fruit from a row of trees, one per tree, without skipping a tree. You have two baskets, and each basket holds only one kind. Write `most_fruit(trees)`. `most_fruit([1, 2, 1, 3, 3, 1, 2])` returns 4. Which rule does the window follow?

### Solution

```python
def most_fruit(trees):
    count = {}
    left = best = 0
    for right, kind in enumerate(trees):
        count[kind] = count.get(kind, 0) + 1
        while len(count) > 2:
            count[trees[left]] -= 1
            if count[trees[left]] == 0:
                del count[trees[left]]
            left += 1
        best = max(best, right - left + 1)
    return best


print(most_fruit([1, 2, 1, 3, 3, 1, 2]))
```

Output:
```text
4
```

The story hides the rule "the longest window with at most two different values". The best window is `[1, 3, 3, 1]`.

### Key points

- A window has no gaps, and its state changes cheaply when one item enters or leaves.
- For the longest valid window: add on the right, shrink from the left while the rule is broken, then compare.
- Both ends only move forward, so the total is O(n).
- It works only if every part of a valid window is also valid.
- Translate "change at most k items" into "the window contains at most k bad items".

### Questions

Question: The sliding window code has a loop inside a loop. Why is it still linear?
Answer: The left end only moves forward and never passes the right end. Over the whole run each end makes at most n moves, so the total is at most about 2n steps.

Question: Why does a sliding window fail for the longest part with a sum of at most k when negative numbers are allowed?
Answer: The pattern drops a start position forever once the window breaks the rule. With negative numbers, a longer window can become valid again, because a later item lowers the sum. So a dropped start might have been the best one.

Question: How do you turn "the longest run of ones if you may flip k zeros" into a window problem?
Answer: Look for the longest window that contains at most k zeros. The state is the number of zeros inside, and the left end moves while that number is larger than k.

Question: You use a dictionary of counts and `len(count)` for the number of different items. What must you not forget?
Answer: To delete a key when its count drops to zero. Otherwise the dictionary still reports it as present, and the window becomes shorter than necessary.

## Shortest windows and counting windows
The last lesson looked for the longest window that follows a rule. Two other questions are common: the shortest window that is good enough, and the number of windows with some property. Both use the same two moving ends, but the moment when you update the answer is different.

### The shortest window that is enough

Example: the numbers are positive, and you want the shortest part with a sum of at least 15. Now a window is good when it contains enough. Every longer window around a good one is also good. So once the window is good, try to make it shorter, and record the length each time while it is still good.

```python
def shortest_with_sum(numbers, goal):
    left = total = 0
    best = None
    for right, number in enumerate(numbers):
        total += number
        while total >= goal:
            length = right - left + 1
            if best is None or length < best:
                best = length
            total -= numbers[left]
            left += 1
    return best


print(shortest_with_sum([5, 1, 3, 10, 2, 8, 4], 15))
print(shortest_with_sum([1, 2], 10))
```

Output:
```text
3
None
```

Compare the two templates. This is the point that people mix up:

| Goal | Shrink while | Update the answer |
|---|---|---|
| longest valid window | the window breaks the rule | after the shrinking loop |
| shortest good window | the window is good | inside the shrinking loop |

Decide what to return when no window is good, here None, before you write the loop.

### The smallest part that contains all letters

Given a text and a word, find the shortest part of the text that contains all letters of the word, with repeats. "Good" now means that every needed letter is covered. Checking all letters in every step is slow, so keep one number, `missing`, that counts how many letters are still needed.

```python
from collections import Counter


def smallest_cover(text, word):
    need = Counter(word)
    missing = len(word)
    left = 0
    best = ""
    for right, letter in enumerate(text):
        if need[letter] > 0:
            missing -= 1
        need[letter] -= 1
        while missing == 0:
            if not best or right - left + 1 < len(best):
                best = text[left : right + 1]
            need[text[left]] += 1
            if need[text[left]] > 0:
                missing += 1
            left += 1
    return best


print(smallest_cover("xaybzcab", "abc"))
print(smallest_cover("aab", "aaa") == "")
```

Output:
```text
cab
True
```

Read `need` like this: a positive value says how many of this letter are still missing, and a negative value says how many extra ones the window has. An entering letter lowers its value, and it lowers `missing` only if it was really needed. When a letter leaves and its value becomes positive, the window is no longer good. The cost is O(length of text + length of word), apart from copying the best part.

### Counting windows

How many parts of a list have a product below 100, with positive numbers? Use the longest valid window again. When the window from `left` to `right` is valid, every window that ends at `right` and starts between them is valid too. That gives `right - left + 1` new windows for this right end. Each window is counted exactly once, at its right end.

```python
def count_small_products(numbers, limit):
    if limit <= 1:
        return 0
    product, left, count = 1, 0, 0
    for right, number in enumerate(numbers):
        product *= number
        while product >= limit:
            product //= numbers[left]
            left += 1
        count += right - left + 1
    return count


print(count_small_products([10, 5, 2, 6], 100))
```

Output:
```text
8
```

With the limit 1 or less no product of positive whole numbers fits, and the inner loop would run past the end of the window. So that case is handled first.

### Exactly k

"Exactly k different values" does not fit the pattern. A window with exactly 2 different values contains shorter windows with 1 value, so parts of a valid window are not all valid. The trick is to count windows with **at most** k, which does fit, and subtract:

```text
exactly(k) = at_most(k) - at_most(k - 1)
```

```python
from collections import Counter


def at_most(items, k):
    inside = Counter()
    left = count = 0
    for right, item in enumerate(items):
        inside[item] += 1
        while len(inside) > k:
            inside[items[left]] -= 1
            if not inside[items[left]]:
                del inside[items[left]]
            left += 1
        count += right - left + 1
    return count


def exactly(items, k):
    return at_most(items, k) - at_most(items, k - 1)


print(exactly([1, 2, 1, 2, 3], 2))
```

Output:
```text
7
```

The seven windows are `[1,2]`, `[2,1]`, `[1,2]`, `[2,3]`, `[1,2,1]`, `[2,1,2]` and `[1,2,1,2]`. The same subtraction works for "exactly k odd numbers" and similar questions.

### Which method for which question

| Question about a part without gaps | Method |
|---|---|
| longest or shortest, rule kept by shrinking or growing | sliding window |
| count with "at most" | window, add `right - left + 1` |
| count with "exactly" | difference of two "at most" counts |
| sum equal to k, with negative numbers | prefix sums and a hash map |
| largest sum, with negative numbers | dynamic programming in one pass |
| maximum inside each window of size k | monotonic queue |

### Exercise

Write `find_orders(text, word)`: all positions in the text where some order of the letters of the word begins. `find_orders("cbaebabacd", "abc")` returns `[0, 6]`. Use O(length of text) steps for a fixed alphabet.

### Solution

```python
from collections import Counter


def find_orders(text, word):
    need = Counter(word)
    missing = len(word)
    starts = []
    for right, letter in enumerate(text):
        if need[letter] > 0:
            missing -= 1
        need[letter] -= 1
        left = right - len(word)
        if left >= 0:
            need[text[left]] += 1
            if need[text[left]] > 0:
                missing += 1
        if missing == 0:
            starts.append(left + 1)
    return starts


print(find_orders("cbaebabacd", "abc"))
```

Output:
```text
[0, 6]
```

This is a window of fixed length with the same `need` and `missing` as before. The window has the right length, so when nothing is missing, it holds exactly the letters of the word.

### Key points

- For the shortest good window, shrink while it is good and record inside that loop.
- Keep one number, such as `missing`, so that you can test the window in O(1).
- Count windows by their right end: a valid window from left to right adds `right - left + 1`.
- For "exactly k", subtract the count for at most k - 1 from the count for at most k.

### Questions

Question: What is the main difference in code between the longest valid window and the shortest good window?
Answer: For the longest one, you shrink while the rule is broken and update the answer after shrinking. For the shortest one, you shrink while the window is still good and update the answer inside that loop, before you remove the left item.

Question: Why do you add `right - left + 1` when you count valid windows?
Answer: That is the number of windows that end at `right` and start between `left` and `right`. All of them are valid, because they are parts of a valid window. Each window is counted once, at its right end.

Question: Why can you not count windows with exactly k different values directly with one window?
Answer: Parts of such a window can have fewer values, so there is no single border between valid and invalid start positions. The windows with at most k values have such a border, and the difference of two such counts gives the answer.

Question: How do you avoid comparing two letter counts completely in each step of the smallest cover problem?
Answer: Keep a counter of letters that are still missing. It changes only when an entering letter was needed or when a leaving letter becomes needed again. The window is good exactly when the counter is zero, which is an O(1) test.
