---
title: Interview preparation
level: advanced
---

## From clues in the problem to a pattern
Interview problems hide their pattern in a story. You find it faster if you read for **clues**: the size of the input, the form of the answer, and a few typical words. This lesson gives you a table of clues and a routine for using it.

### Clues in the text

| Clue | Try first |
|---|---|
| sorted input, or "find the first that ..." | binary search |
| "smallest X so that it works", "minimize the largest" | binary search on the answer |
| pair or triple with a sum, sorted or sortable | two pointers |
| pair with a sum, positions needed | hash map |
| part without gaps, longest or shortest, rule or limit | sliding window |
| part without gaps with an exact sum, negative numbers | prefix sums and hash map |
| many sums of ranges, data does not change | prefix sums |
| many changes to ranges, one look at the end | difference array |
| meetings, bookings, ranges that overlap | sort by start or end, sweep line |
| next larger or smaller item, how far can it extend | monotonic stack |
| maximum of each window | monotonic queue |
| k largest, k nearest, k most frequent | heap of size k, quickselect |
| merge many sorted lists | heap |
| all subsets, orders, ways to place, "list all" | backtracking |
| number of ways, best value, "can you reach" | dynamic programming |
| choose items under a limit | knapsack |
| two texts, fewest changes, common part | table over two positions |
| best way to cut or combine neighbors | interval DP |
| n up to 20, sets, assignment | bitmask DP |
| fewest steps, all steps cost the same | BFS |
| groups, islands, connected or not | DFS, BFS or union-find |
| connections arrive one by one | union-find |
| before, after, depends on | topological order |
| cheapest way with weights | Dijkstra, or Bellman-Ford with negative weights |
| connect everything as cheaply as possible | minimum spanning tree |
| words with the same beginning | trie |
| every item twice except one | XOR |
| linked list, cycle, O(1) memory | fast and slow pointers |
| stream, unknown length, little memory | reservoir, heap, counters |

A clue is a suggestion and not a proof. Check that the condition of the pattern holds. For a window: does shrinking repair the rule? For a greedy method: is there an exchange argument? For binary search on the answer: does a larger value always work too?

### The size decides between candidates

If two patterns fit, look at the limits. "Number of ways to reach a sum" with a sum up to 10^4 is a DP table. With 40 numbers and sums up to 10^12, it is meet in the middle. "Shortest path" with 300 nodes and all pairs is Floyd-Warshall, and with 10^5 nodes and one start it is Dijkstra.

### A routine for the first ten minutes

1. **Repeat** the task in your own words, with input and output.
2. **Ask** about sizes, negative numbers, duplicates, empty input, ties, and whether you may change the input.
3. **Do one example by hand.** Watch what you do. Your own steps often show the pattern.
4. **Name the simple solution** and its cost. You now have something that works.
5. **Find the waste.** What is computed twice? What do you search for again and again? A repeated search suggests a hash map or a sorted order. A repeated subproblem suggests DP. Comparisons that can never win suggest pointers, a stack or a greedy rule.
6. **Say the plan and its cost** before you write code, and wait for a reaction.

### Reading three problems

**"Given the opening hours of a set of machines and their start and end times, find the smallest number of technicians so that each running machine has one."** Start and end times mean intervals. "Each running machine has one" asks for the largest number at the same time. So it is a sweep line.

**"A text editor wants to break a paragraph into lines so that the sum of the squared empty space is as small as possible."** A best value, and each decision (where does this line end) leaves a smaller problem of the same kind. Filling each line as far as possible is greedy and can fail, because the last lines pay for it. So it is DP along a line.

**"Find the smallest speed at which a robot can visit all rooms before the battery is empty."** "Smallest speed at which it works", and a higher speed always works too. So it is binary search on the answer, with a simulation as the check.

### When no clue helps

- Solve a smaller or simpler version: one dimension instead of two, no duplicates, k = 1.
- Sort the input and look again.
- Turn the question around: start from the goal, count what is not wanted, or fix the answer and check it.
- Fix one part of the answer, such as the middle item, the last action or the top row, and see what remains.
- Think about which information you would need at position i to continue. That is often the state of a DP or the content of a hash map.

### Exercise

Name a pattern and the cost for each task.

1. Find the shortest part of a log, with n lines, that contains all 5 given error codes.
2. Each of n buildings has a height. For each one, how many buildings directly to its right, without a gap, are lower than it?
3. 12 workers and 12 machines, with a given time for each pair. Find the assignment with the smallest total time.
4. A list of software packages with needs. Find an order for the installation or report that it is impossible.
5. Find the largest number of non-overlapping talks that one person can hear.
6. Points on a map. Connect all with the shortest total length of cable.

### Solution

1. Shortest window that contains enough: sliding window with counts, O(n).
2. Nearest building to the right that is at least as tall: monotonic stack, O(n). The answer is the number of buildings between the two, or up to the end of the row.
3. Assignment with a small n: bitmask DP, O(2^12 * 12), about 50,000 steps. For large n, the Hungarian algorithm.
4. Topological order, O(V + E). A cycle makes it impossible.
5. Greedy, sorted by end time, O(n log n).
6. Minimum spanning tree. All pairs are possible edges, so Prim in O(n²).

### Key points

- Read for the size of the input, the form of the answer and typical words.
- A clue suggests a pattern. Then check the condition that the pattern needs.
- Say the simple solution and its cost first, and then look for repeated work.
- If you are stuck, simplify, sort, reverse the question, or fix one part of the answer.

### Questions

Question: How do you decide between a sliding window and prefix sums for a problem about subarrays?
Answer: A window needs the property that adding an item changes the condition in one direction only, for example sums of positive numbers with a limit. With negative numbers or an exact sum this fails. Then running totals in a hash map find the matching start in O(1).

Question: A problem asks for "the number of ways". Which patterns do you consider?
Answer: Mostly dynamic programming, because ways can be added over the last decision. If there is a closed formula, such as grid paths without obstacles, a binomial coefficient is faster. Backtracking only fits if all ways must be listed or the input is tiny.

Question: You have an O(n²) solution, and the interviewer asks for something better. How do you proceed?
Answer: Ask what the inner loop is looking for. If it searches for a value, try a hash map or a sorted order with binary search. If it recomputes a sum or a maximum over a range, keep it up to date with a window, prefix sums, a heap or a monotonic queue.

Question: The limit is n = 18. What does this tell you?
Answer: An exponential solution in O(2^n * n) or O(2^n * n²) is probably intended, since 2^18 is only about 260,000. So think of subsets as bitmasks, or of backtracking with pruning. The small limit is also a hint that the problem may be NP-hard.

## Tricky cases that break correct ideas
Many candidates find the right algorithm and still fail, because the code breaks for a special input. This lesson collects the cases that cause most of these failures. Use it as a checklist before you say "done".

### Inputs at the edge

| Input | What breaks |
|---|---|
| empty list or text | `items[0]`, `max(items)`, division by the length |
| one item | loops over pairs, `mid + 1` |
| all items equal | quicksort partitions, "second largest", windows |
| already sorted or reversed | bad pivots, stacks that never pop |
| negative numbers and zero | windows on sums, products, starting a maximum with 0 |
| target equals an item | pair with itself, `<` or `<=` |
| no valid answer | returning a wrong default instead of None or -1 |
| very large numbers | overflow in other languages, tables indexed by value |
| disconnected graph | a single start instead of a loop over all nodes |
| self loop or double edge | cycle detection, bridges |

### Bugs that look right

**The starting value.** What is wrong here?

```python
def largest_drop(prices):
    best = 0
    high = prices[0]
    for price in prices:
        high = max(high, price)
        best = max(best, high - price)
    return best


def largest_gain(changes):
    best = 0
    for change in changes:
        best = max(best, change)
    return best


print(largest_drop([5, 9, 3, 7]), largest_gain([-4, -2, -9]))
```

Output:
```text
6 0
```

The first function is right, because "no drop" is a drop of 0. The second one is wrong if the task asks for the largest change: the answer is -2, and 0 is not in the list. A start with 0 is a decision about the empty case. Use the first item or minus infinity when an empty choice is not allowed.

**The shared row.** A grid made with `*` repeats one row object.

```python
wrong = [[0] * 2] * 2
wrong[0][0] = 7
right = [[0] * 2 for _ in range(2)]
right[0][0] = 7
print(wrong, right)
```

Output:
```text
[[7, 0], [7, 0]] [[7, 0], [0, 0]]
```

**Changing a collection while you loop over it.** Removing items from a list in a `for` loop skips the item after each removed one. Changing the size of a dictionary or set during a loop raises an error. Loop over a copy, or build a new collection.

**A default argument that remembers.** `def search(node, seen=set())` creates the set once. A second call starts with the nodes of the first. Use `None` as the default and create the set inside.

**Remainders and division of negative numbers.** In Python, `-7 // 2` is -4 and `-7 % 2` is 1. In C, Java and JavaScript the quotient is cut toward zero, and the remainder is -1. So `x % 2 == 1` is not a test for odd numbers in these languages. Use `x % 2 != 0`.

**Comparing floating point numbers.** `0.1 + 0.2 == 0.3` is False. Work with whole numbers, such as cents, or compare with a tolerance.

### Order of steps

Some errors come from two correct lines in the wrong order:

- Hash map for pairs: check, then store.
- Sliding window: repair the window, then update the longest length.
- One-row DP: save the old value before you overwrite it.
- Backtracking: undo in the reverse order of the changes.
- BFS: mark when you add to the queue.
- State machine: compute all new states from the old ones.

### A pattern that does not apply

| Tempting | Counterexample |
|---|---|
| largest coin first | coins 1, 3, 4 and the amount 6 |
| Dijkstra with a negative edge | A to B costs 2, A to C costs 5, C to B costs -4 |
| window for "sum at most k" with negative numbers | `[3, -5, 4]` with k = 2 |
| binary search on an unsorted list | any |
| BFS for weighted edges | one edge of 10 against two edges of 1 |
| shortest item first for value | knapsack with whole items |

Keep these small examples in your memory. They answer the question "why does that not work" in a few seconds.

In the third row, the whole list has the sum 2, so the answer is 3. A window that shrinks as soon as the sum is above 2 throws away the 3 at the first step and never sees the full list.

### Test aloud

Before the interviewer asks, take a small normal input and walk through the code line by line with the real values. Then take one edge case. Do not read what you meant to write. Read what is there. Two minutes here find most mistakes.

### Exercise

This function should return the length of the longest run of equal neighbors. Find two inputs for which it fails, and correct it.

```python
def longest_run(items):
    best = 0
    run = 1
    for i in range(1, len(items)):
        if items[i] == items[i - 1]:
            run += 1
        else:
            best = max(best, run)
            run = 1
    return best
```

### Solution

For `[4, 7, 7, 7]` it returns 1, because the last run is never compared. For `[5]` it returns 0, and the right answer is 1. The comparison must happen in every step, and one item is a run of length 1.

```python
def longest_run(items):
    best = run = min(len(items), 1)
    for i in range(1, len(items)):
        run = run + 1 if items[i] == items[i - 1] else 1
        best = max(best, run)
    return best


print([longest_run(x) for x in ([4, 7, 7, 7], [5], [], [1, 1, 2])])
```

Output:
```text
[3, 1, 0, 2]
```

"The last group is forgotten" is a very common bug in code that works on groups. Updating the best value in every step avoids it. A sentinel at the end is another way.

### Key points

- Go through the edge list: empty, one item, all equal, sorted, negative, no answer, disconnected.
- A starting value of 0 allows an empty choice. Decide whether that is wanted.
- Check the order of paired steps: check then store, repair then update, save then overwrite.
- Know one small counterexample for each tempting shortcut.
- Trace the real code with real values before you say that you are done.

### Questions

Question: Which test inputs do you try first for a function on a list of numbers?
Answer: A normal small case that I can verify by hand, then the empty list, one item, all items equal, a list with negative numbers, and a case without a valid answer. If the order matters, I add a sorted and a reversed list.

Question: Give a small example where Dijkstra's algorithm fails with a negative edge.
Answer: Edges from A to B with 2, A to C with 5, and C to B with -4. The algorithm finishes B with distance 2 and then finds that the way over C costs 1. A version that never returns to finished nodes reports 2, which is wrong.

Question: Why is `x % 2 == 1` a risky test for odd numbers?
Answer: In languages such as C, Java and JavaScript the remainder of a negative odd number is -1, so the test fails for it. Comparing with not equal to 0 works everywhere. In Python the remainder has the sign of the divisor, so the test happens to be right.

Question: Your solution works on all examples but fails a hidden test with one item. What are typical reasons?
Answer: A loop that starts at the second item never runs, so a result that is only updated in the loop keeps its first value. Other reasons are pointers that assume two different positions, or an access to `items[1]`. Starting the result with the value for one item usually fixes it.

## Worked interview scenarios
Longer interviews begin with a simple question and then change it. The interviewer wants to see how you adapt. Each scenario here shows a way to talk through such a conversation. Read the question, stop, and think of your own answer first.

### Scenario 1: the heaviest truck

"Cities are joined by roads, and each road has a weight limit. What is the heaviest truck that can drive from A to B?"

**Understand.** A path is as strong as its weakest road. You want the path whose weakest road is as strong as possible. This is a largest minimum.

**Three solutions.** First, binary search on the answer: for a weight w, use only roads with a limit of at least w, and check with BFS whether B can be reached. A lighter truck can use the same path, so the answers are monotonic. Second, Dijkstra with a changed distance: the value of a path is its smallest limit, and you always take the node with the largest value. Third, union-find: add roads from the strongest to the weakest until A and B are in the same group. The last added road is the answer.

```python
def heaviest_truck(roads, start, goal):
    parent = {}

    def find(city):
        parent.setdefault(city, city)
        while parent[city] != city:
            parent[city] = parent[parent[city]]
            city = parent[city]
        return city

    for limit, a, b in sorted(roads, reverse=True):
        parent[find(a)] = find(b)
        if find(start) == find(goal):
            return limit
    return None


roads = [(4, "A", "C"), (9, "A", "D"), (6, "D", "C"), (7, "C", "B"), (3, "A", "B")]
print(heaviest_truck(roads, "A", "B"))
```

Output:
```text
6
```

The third one is the shortest, in O(E log E).

**Follow-up: "Now there are a million questions for different pairs of cities."** Build the maximum spanning tree once. The path between two cities inside this tree has the best possible weakest road. For each question, find the smallest limit on the tree path. With jump pointers, which store for each node the ancestor 1, 2, 4, 8 steps up and the smallest limit on the way, that is O(log V) per question.

### Scenario 2: breaking lines

"Break a list of words into lines of at most `width` letters, with one space between words. The cost of a line is the square of the empty space at its end. The last line is free. Find the smallest total cost."

**First idea.** Fill each line as far as possible. Test it with a small case: words of length 3, 2, 2 and 5 and width 6. Greedy makes lines "3 2", "2", "5" with cost 0 + 16. The other way, "3", "2 2", "5", costs 9 + 1 = 10. So greedy fails.

**DP.** State: `cost[i]` is the smallest cost for the words from i to the end. Choice: the first line takes the words i to j. Start: nothing left costs 0. Order: from the end to the front. The answer is `cost[0]`.

```python
def break_lines(words, width):
    n = len(words)
    cost, cut = [0] * (n + 1), [n] * (n + 1)
    for i in range(n - 1, -1, -1):
        cost[i], used = float("inf"), -1
        for j in range(i, n):
            used += len(words[j]) + 1
            if used > width:
                break
            line = 0 if j == n - 1 else (width - used) ** 2
            if line + cost[j + 1] < cost[i]:
                cost[i], cut[i] = line + cost[j + 1], j + 1
    lines, i = [], 0
    while i < n:
        lines.append(" ".join(words[i : cut[i]]))
        i = cut[i]
    return cost[0], lines


print(break_lines(["aaa", "bb", "cc", "ddddd"], 6))
```

Output:
```text
(10, ['aaa', 'bb cc', 'ddddd'])
```

The time is O(n * words per line). **Follow-up: "A word can be longer than the width."** Then no line can hold it, and the cost stays infinite. Ask what the product wants: split the word, or let it stand alone on a line that is too long.

### Scenario 3: who pays whom

"Friends paid for each other on a trip. Find the smallest number of payments that settles everything."

**Simplify first.** Only the balance of each person matters. Add up what each one gets and owes, and drop everyone at 0. The number of original payments is no longer important.

**A good simple rule.** Let the person with the largest debt pay the person with the largest claim, as much as possible. Each payment settles at least one person, and the last payment settles two, so n - 1 payments are always enough.

**Is it the smallest number?** Not always. If a group of people has balances that add up to 0, they can settle among themselves, and each such group saves one payment. So the answer is n minus the largest number of groups with sum 0. Finding these groups contains the subset sum problem, so the task is NP-hard. For a group of friends, n is small, and a bitmask DP is fine.

```python
def fewest_payments(balances):
    debts = [b for b in balances if b]
    n = len(debts)
    total = [0] * (1 << n)
    groups = [0] * (1 << n)
    for mask in range(1, 1 << n):
        low = mask & -mask
        total[mask] = total[mask ^ low] + debts[low.bit_length() - 1]
        groups[mask] = max(
            groups[mask ^ 1 << i] for i in range(n) if mask >> i & 1
        )
        if total[mask] == 0:
            groups[mask] += 1
    return n - groups[-1]


print(fewest_payments([5, -5, 3, -2, -1, 0]), fewest_payments([4, -1, -3]))
```

Output:
```text
3 2
```

`groups[mask]` is the largest number of groups with sum 0 that can be completed one after another when the people of the mask are added in some order. The time is O(2^n * n).

### Scenario 4: the most searched words

"Show the 10 most searched terms of the last hour, updated each minute."

**Ask.** How many searches per minute, how many different terms, and must the result be exact? The answer decides everything.

**Exact version.** Keep a counter per minute for the last 60 minutes, and one total counter. Each minute, add the new counter and subtract the one that leaves the hour. This is a sliding window over counters. Then take the top 10 with a heap of size 10 over the totals.

**Too many terms for one machine.** Split the terms by hash over several machines. All searches for one term go to the same machine, so its count is complete there. Each machine sends its own top 10, and a final step merges these lists. The true top 10 is among them, because each of these terms is in the top 10 of its machine.

**Approximate version.** Use a count-min sketch for the counts and a small heap of candidates. The counts can be too high but never too low, and the memory is fixed.

### How to talk

- State an assumption when you make one: "I assume that weights are positive."
- Offer the simple version first, and then improve it.
- When a follow-up changes a condition, say which part of your argument breaks. That leads you to the new solution.
- Give the cost in the terms of the task, such as words, roads or people, not only n.

### Exercise

"Users rate each other's trips. Given pairs of users who know each other, suggest to a user the people they do not know yet, with the most common friends first." Write `suggest(pairs, user)`, with ties in the order of the names. Then answer: what changes if a user has a million friends?

### Solution

People to suggest are exactly two steps away in the graph. Count over how many friends each of them is reached.

```python
from collections import Counter, defaultdict


def suggest(pairs, user):
    friends = defaultdict(set)
    for a, b in pairs:
        friends[a].add(b)
        friends[b].add(a)
    common = Counter(
        other
        for friend in friends[user]
        for other in friends[friend]
        if other != user and other not in friends[user]
    )
    return sorted(common, key=lambda name: (-common[name], name))


pairs = [("ann", "bo"), ("ann", "cy"), ("bo", "di"), ("cy", "di"), ("cy", "eli")]
print(suggest(pairs, "ann"))
```

Output:
```text
['di', 'eli']
```

The cost is the sum of the friend counts of all friends. With a million friends this is too much for one request. Options are to compute suggestions in the background, to look only at a random sample of the friends, or to skip accounts with very many contacts, because they say little about closeness. Then keep only the top k with a heap instead of sorting everything.

### Key points

- Name several solutions and say why you choose one.
- Test the greedy idea on a tiny example before you trust it.
- Reduce the input to what matters, such as the balances of people.
- A follow-up changes one condition. Say which step of your reasoning it breaks.
- Ask about sizes and exactness before you design for large data.

### Questions

Question: How do you find the route between two cities whose weakest bridge is as strong as possible?
Answer: Add the roads from the strongest to the weakest with union-find until both cities are connected. The road that connects them has the answer. Dijkstra with the minimum instead of the sum, or binary search on the limit with BFS, also work.

Question: Why does filling each line as far as possible not give the smallest sum of squared gaps?
Answer: A full line can force the next line to be almost empty, and the square punishes one large gap more than two medium ones. For lengths 3, 2, 2, 5 and width 6, greedy costs 16, and moving one word down costs 10. DP compares both choices.

Question: How do you settle debts in a group with few payments, and why is the smallest number hard to find?
Answer: Compute the balance of each person, and match the largest debt with the largest claim, which needs at most n - 1 payments. Fewer are possible when groups of people have balances that add up to zero. Finding as many such groups as possible contains subset sum, so it is NP-hard.

Question: Counting search terms is split over many machines. Why must each term always go to the same machine?
Answer: Otherwise its count is spread out, and a term that is popular in total could miss the top 10 on every machine. If all searches of a term meet on one machine, its count is complete, and merging the local top lists gives the exact result.
