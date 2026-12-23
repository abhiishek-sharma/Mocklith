---
title: Algorithms
group: foundations
summary: Measure cost, pick a known approach and explain why it is correct and fast enough.
aliases: algorithm design, Big O, time complexity
---

# Basic

## Big O describes how work grows
Big O tells you how the work grows when the input grows. It does not tell you the time in seconds. One loop over n items is O(n): twice the items, twice the work. A loop inside a loop over the same items is O(n²): twice the items, four times the work. Cutting the input in half at each step is O(log n), which grows very slowly. You drop constant factors, because they do not change the shape of the growth. For small inputs those constants still matter, so a simple O(n²) method can be faster for ten items. Say which case you mean, usually the worst one, and mention memory as well as time.

```python
def steps(n):
    linear = n
    pairs = n * (n - 1) // 2
    halving = 0
    while n > 1:
        n //= 2
        halving += 1
    return linear, pairs, halving


for n in (10, 100, 1000):
    print(n, steps(n))
```

Output:
```text
10 (10, 45, 3)
100 (100, 4950, 6)
1000 (1000, 499500, 9)
```

Question: Method A is O(n²) and method B is O(n log n), but A is faster in your test with 20 items. How can both be true?
Answer: Big O describes growth for large inputs and leaves out constant factors. A may do less work per step, so it wins for small inputs, and B wins when the input gets large.

## Binary search needs sorted data
To find a value in a sorted list, look at the middle. If the value you want is smaller, throw away the right half, otherwise the left half. Each step halves what is left, so a million items need about 20 steps. The data must be sorted, or you throw away the wrong half without any error. If you search only once, a simple walk through the list is cheaper than sorting first. Most mistakes happen at the borders: an endless loop because the range does not shrink, or a missed last item. Fix one meaning for your two limits, for example "the answer is between low and high, both included", and keep it in every line.

```python
def search(items, target):
    low, high = 0, len(items) - 1
    while low <= high:
        middle = (low + high) // 2
        if items[middle] == target:
            return middle
        if items[middle] < target:
            low = middle + 1
        else:
            high = middle - 1
    return -1


numbers = [3, 8, 15, 21, 42]
print(search(numbers, 21), search(numbers, 4))
```

Output:
```text
3 -1
```

Question: Why do the lines set low to middle + 1 and high to middle - 1, and not just to middle?
Answer: The middle was already checked, so it can be left out. If a limit stayed at middle, a range of one or two items might never shrink, and the loop would not end.

## Recursion and the base case
A recursive function solves a problem by calling itself on a smaller version of it. It needs two parts: a base case that is answered directly, and a step that moves closer to it. Without a base case, or when the step does not get smaller, the calls never end and the program stops with a stack overflow. Recursion fits data that contains itself, such as folders in folders or trees. Each open call uses memory on the call stack, so very deep recursion is a risk in many languages. Then use a loop with your own stack. To write one, trust that the call works for the smaller part, and only think about how to use its answer.

```python
def total_size(folder):
    size = 0
    for item in folder.values():
        if isinstance(item, dict):
            size += total_size(item)  # smaller problem
        else:
            size += item  # base case: a file
    return size


print(total_size({"a.txt": 10, "photos": {"b.jpg": 200, "old": {"c.jpg": 50}}}))
```

Output:
```text
260
```

Question: A recursive function works for small inputs but crashes for a very deep structure. Why, and what can you do?
Answer: Every open call takes space on the call stack, and a deep structure uses it all. Change the function to a loop that keeps its own stack in normal memory.

## Trade memory for time with a hash map
Many slow solutions compare each item with every other item. Often you can remember what you have already seen and answer in one step. Example: find two numbers with a given sum. The simple way tries all pairs, which is O(n²). With a hash map, you walk once through the list, and for each number you ask whether the missing part was seen before. That is O(n) time and O(n) extra memory. The same idea finds duplicates, counts things and groups words. Look for the question "have I seen this before?" in the problem. Be careful with the order: check first and store afterwards, or a number may be paired with itself.

```python
def two_sum(numbers, target):
    seen = {}
    for index, number in enumerate(numbers):
        missing = target - number
        if missing in seen:
            return seen[missing], index
        seen[number] = index
    return None


print(two_sum([8, 3, 11, 5], 16))
print(two_sum([8, 1], 16))
```

Output:
```text
(2, 3)
None
```

Question: In this solution, why do you check for the missing number before you store the current one?
Answer: If you stored it first, a number that is exactly half of the target would find itself and be used twice. Checking first makes sure that the partner comes from an earlier position.

# Intermediate

## Two pointers and sliding windows
Some problems ask about a part of a list or text without gaps, such as the longest piece without a repeated letter. Checking every piece takes O(n²) or more. A sliding window keeps two positions, left and right. The right one moves forward and adds an item. When the window breaks the rule, the left one moves forward until it is valid again. Each position only moves forward, so both together make at most 2n moves, and the whole is O(n). This works when making the window smaller can repair it. For the sum of numbers with negative values that is no longer true, because removing an item can make the sum larger, so you need another idea, such as prefix sums.

```python
def longest_without_repeat(text):
    last_seen = {}
    left = best = 0
    for right, char in enumerate(text):
        if last_seen.get(char, -1) >= left:
            left = last_seen[char] + 1
        last_seen[char] = right
        best = max(best, right - left + 1)
    return best


print(longest_without_repeat("abcabcd"), longest_without_repeat("aaa"))
```

Output:
```text
4 1
```

Question: A sliding window has a loop inside a loop in many versions. Why is it still linear and not quadratic?
Answer: Both positions only move forward and never go back. Each one passes over the list at most once, so the total number of moves is at most about two times the length.

## Breadth first and depth first search
Both visit every node that can be reached in a graph, but in a different order. Breadth first search uses a queue and visits all nodes one step away, then two steps away, and so on. So when every edge counts the same, it finds a shortest path. Depth first search uses a stack or recursion and follows one path to its end before it goes back. It fits finding cycles, ordering tasks and trying all possibilities. Both take O(nodes + edges). In both, mark visited nodes, or a cycle makes them run forever. In breadth first search, mark a node when you put it in the queue and not when you take it out, or the same node enters many times.

```python
from collections import deque


def fewest_steps(graph, start, goal):
    queue, distance = deque([start]), {start: 0}
    while queue:
        node = queue.popleft()
        if node == goal:
            return distance[node]
        for other in graph.get(node, []):
            if other not in distance:
                distance[other] = distance[node] + 1
                queue.append(other)
    return None


graph = {"A": ["B", "C"], "B": ["D"], "C": ["D"], "D": ["E"]}
print(fewest_steps(graph, "A", "E"))
```

Output:
```text
3
```

Question: Why does breadth first search find a shortest path when all edges count the same, while depth first search may not?
Answer: Breadth first visits nodes in order of their distance, so it first reaches the goal by a path with the fewest edges. Depth first follows one path to the end and may arrive by a long way first.

## Merge sort and quick sort
Both split the work and take about n log n steps on average, but in different ways. Merge sort cuts the list in half, sorts each half and merges them. It always takes O(n log n), and it is stable, which means that equal items keep their order. It needs extra memory for merging. Quick sort picks a pivot, moves smaller items to one side and larger to the other, and sorts each side. It needs little extra memory and is fast in practice. With a bad pivot, for example always the first item of a list that is already sorted, it falls to O(n²). A random pivot makes this very unlikely. In real work use the language's own sort. Stability matters when you sort by one field after another.

```python
people = [("Mina", "Delhi"), ("Omar", "Pune"), ("Ana", "Delhi"), ("Bo", "Pune")]

by_name = sorted(people)
by_city = sorted(by_name, key=lambda person: person[1])  # stable
print([name for name, city in by_city])
```

Output:
```text
['Ana', 'Mina', 'Bo', 'Omar']
```

Question: You sort people by name and then by city. Why does the second sort need to be stable?
Answer: Only a stable sort keeps the earlier order for people with the same city. So within each city the names stay sorted; an unstable sort could mix them again.

## Dynamic programming reuses answers
Some problems split into smaller ones that appear again and again. Dynamic programming solves each smaller problem once and saves the answer. You need three things: what one saved answer means, how it follows from smaller ones, and the starting values. Example: the fewest coins for an amount. The best for 6 is one coin plus the best for the amount left after that coin. Taking the largest coin each time looks right but can fail: with coins 1, 3 and 4, it pays 6 with 4 + 1 + 1, while 3 + 3 is better. Write the plain recursive version first, save its results, and turn it into a loop later if needed.

```python
def fewest_coins(coins, amount):
    best = [0] + [None] * amount
    for value in range(1, amount + 1):
        options = [best[value - c] for c in coins if c <= value and best[value - c] is not None]
        if options:
            best[value] = min(options) + 1
    return best[amount]


print(fewest_coins([1, 3, 4], 6))
print(fewest_coins([4], 6))
```

Output:
```text
2
None
```

Question: How can you tell that a problem may suit dynamic programming?
Answer: The best answer can be built from the best answers of smaller versions, and the same smaller versions come up many times. Saving them then removes repeated work.

# Advanced

## Shortest paths with weights
When edges have different lengths, counting edges is no longer enough. Dijkstra's algorithm always takes the unfinished node with the smallest known distance and checks whether the way through it is shorter for its neighbors. A priority queue finds that node quickly, which gives about O((nodes + edges) log nodes). The reason it is correct is also its limit: when a node is taken, no later path can be shorter, because every further edge adds zero or more. With a negative edge this is false, and the result can be wrong. Then use Bellman-Ford, which is slower but also finds negative cycles. A common way in code is to leave old entries in the queue and skip them when they come out.

```python
import heapq


def shortest(graph, start):
    distance, heap = {start: 0}, [(0, start)]
    while heap:
        far, node = heapq.heappop(heap)
        if far > distance[node]:
            continue  # an old entry
        for other, length in graph.get(node, []):
            new = far + length
            if new < distance.get(other, float("inf")):
                distance[other] = new
                heapq.heappush(heap, (new, other))
    return distance


roads = {"A": [("B", 7), ("C", 2)], "C": [("B", 3), ("D", 8)], "B": [("D", 1)]}
print(shortest(roads, "A"))
```

Output:
```text
{'A': 0, 'B': 5, 'C': 2, 'D': 6}
```

Question: Why can Dijkstra's algorithm give a wrong answer when an edge has a negative length?
Answer: It treats a node as finished when it has the smallest distance, because further edges can only add length. A negative edge could later make a shorter path to that node, which breaks this assumption.

## Ordering tasks that depend on each other
Build steps, courses and database changes often depend on each other. A topological order puts each task after everything it needs. One method counts, for each task, how many needed tasks are still open. Start with all tasks that have none. Take one, reduce the count of the tasks that wait for it, and add those that reach zero. This takes O(tasks + dependencies). If you stop before all tasks are done, the rest contains a cycle, and no valid order exists. So the same method also finds cycles. There can be many valid orders, so do not write tests that expect one of them unless you fix the choice, for example by name. All tasks that are ready at the same time could also run in parallel.

```python
def order(needs):
    open_count = {task: len(before) for task, before in needs.items()}
    waiting = {task: [t for t in needs if task in needs[t]] for task in needs}
    ready = sorted(t for t, count in open_count.items() if count == 0)
    done = []
    while ready:
        task = ready.pop(0)
        done.append(task)
        for other in waiting[task]:
            open_count[other] -= 1
            if open_count[other] == 0:
                ready.append(other)
    return done if len(done) == len(needs) else "cycle"


print(order({"test": ["build"], "build": ["fetch"], "fetch": [], "ship": ["test"]}))
print(order({"a": ["b"], "b": ["a"]}))
```

Output:
```text
['fetch', 'build', 'test', 'ship']
cycle
```

Question: How does this method discover that two tasks depend on each other in a circle?
Answer: Tasks in a cycle always wait for each other, so their count never reaches zero and they are never taken. If fewer tasks are finished than exist, a cycle is left.

## When a greedy choice is correct
A greedy algorithm takes the best looking option at each step and never goes back. It is short and fast, but it is only correct for some problems, so you must give a reason. Example: fit as many meetings as possible into one room. Always taking the meeting that ends first is right. The reason is an exchange argument. Take any best plan and replace its first meeting with the one that ends first. The rest still fits, because the room is free at least as early, so the plan is no worse. Choosing the shortest meeting or the earliest start has no such argument, and a small example breaks it. Before you trust a greedy idea, try to break it with small cases. If you succeed, think of dynamic programming.

```python
def most_meetings(meetings):
    chosen, free_from = [], 0
    for start, end in sorted(meetings, key=lambda m: m[1]):
        if start >= free_from:
            chosen.append((start, end))
            free_from = end
    return chosen


print(most_meetings([(0, 10), (1, 3), (3, 5), (4, 6), (6, 9)]))
```

Output:
```text
[(1, 3), (3, 5), (6, 9)]
```

Question: Why is choosing the meeting that ends first safe, while choosing the shortest meeting is not?
Answer: Ending first leaves the most free time, so it can replace the first meeting in any best plan without harm. A short meeting can lie across two others that would both fit without it.

## Backtracking with early stops
Some problems ask for all combinations, or for one that follows many rules, such as a timetable or a puzzle. Backtracking builds an answer step by step. At each step it tries one option, goes deeper, then removes the option and tries the next. The number of combinations grows very fast, so the important part is stopping early: as soon as a partial answer cannot become valid, leave it. Good choices are to sort the options, so that you can stop when one is already too large, and to begin with the part that has the fewest options. Two common bugs are forgetting to remove the option after trying it, and saving a link to the list you are changing instead of a copy.

```python
def combinations(numbers, target):
    numbers, found = sorted(numbers), []

    def extend(start, left, chosen):
        if left == 0:
            found.append(chosen[:])  # a copy
            return
        for i in range(start, len(numbers)):
            if numbers[i] > left:
                break  # all later ones are larger
            chosen.append(numbers[i])
            extend(i + 1, left - numbers[i], chosen)
            chosen.pop()

    extend(0, target, [])
    return found


print(combinations([5, 2, 3, 8, 6], 8))
```

Output:
```text
[[2, 6], [3, 5], [8]]
```

Question: Backtracking still tries many combinations. Why is it often much faster than testing every full combination?
Answer: It checks partial answers and leaves a path as soon as it cannot work. That skips all full combinations that begin that way, which can be a very large share of them.
