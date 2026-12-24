---
title: Graphs
summary: Visit each place once, find an order and find the shortest way.
---

## Count the islands
Level: basic
Function: count_islands(grid: string[]) -> int

In `grid`, `1` is land and `0` is water. Land cells that touch up, down, left or right belong to the same island. Return the number of islands.

Cases:
["11000", "11000", "00100", "00011"] => 3
["11110", "11010", "11000", "00000"] => 1
["0"] => 0
["101", "010", "101"] => 5
["1"] => 1

Hint: When you find new land, visit all the land connected to it at once.
Approach: Start a search from each land cell that was not visited yet, and count those starts. Depth-first and breadth-first search both work. Time O(rows * columns).

```python
def count_islands(grid):
    land = {(r, c) for r, row in enumerate(grid) for c, cell in enumerate(row) if cell == "1"}
    islands = 0
    while land:
        islands += 1
        stack = [land.pop()]
        while stack:
            row, column = stack.pop()
            for near in (
                (row + 1, column),
                (row - 1, column),
                (row, column + 1),
                (row, column - 1),
            ):
                if near in land:
                    land.remove(near)
                    stack.append(near)
    return islands
```

## Minutes until all are ripe
Level: intermediate
Function: minutes_to_ripen(grid: int[][]) -> int

In `grid`, 0 is empty, 1 is a green fruit and 2 is a ripe fruit. Every minute, each ripe fruit ripens the green ones directly next to it. Return the number of minutes until no green fruit is left, or -1 if some never ripen.

Cases:
[[2, 1, 1], [1, 1, 0], [0, 1, 1]] => 4
[[2, 1, 1], [0, 1, 1], [1, 0, 1]] => -1
[[0, 2]] => 0
[[1]] => -1
[[2, 1, 1, 1, 2]] => 2

Hint: All ripe fruits start at the same moment.
Approach: Breadth-first search that starts from every ripe fruit at once. Each round is one minute. At the end, check whether a green fruit is left. Time O(rows * columns).

```python
def minutes_to_ripen(grid):
    green = {(r, c) for r, row in enumerate(grid) for c, cell in enumerate(row) if cell == 1}
    ripe = [(r, c) for r, row in enumerate(grid) for c, cell in enumerate(row) if cell == 2]
    minutes = 0
    while green and ripe:
        minutes += 1
        reached = []
        for row, column in ripe:
            for near in (
                (row + 1, column),
                (row - 1, column),
                (row, column + 1),
                (row, column - 1),
            ):
                if near in green:
                    green.remove(near)
                    reached.append(near)
        ripe = reached
    return -1 if green else minutes
```

## Can you finish all courses
Level: intermediate
Function: can_finish(courses: int, needs: int[][]) -> bool

The courses are numbered from 0. A pair `a b` in `needs` means that you must finish course `b` before course `a`. Return true if some order lets you finish them all.

Cases:
2, [[1, 0]] => true
2, [[1, 0], [0, 1]] => false
3, [] => true
4, [[1, 0], [2, 1], [3, 2], [1, 3]] => false
4, [[1, 0], [2, 0], [3, 1], [3, 2]] => true

Hint: When is it impossible? Think of the pairs as arrows.
Hint: Start with the courses that need nothing.
Approach: Take a course with no open needs, remove it, and lower the count for the courses that waited for it. If all of them can be taken this way, there is no circle. This is topological sorting, in O(courses + pairs).

```python
def can_finish(courses, needs):
    waiting = [0] * courses
    unlocks = [[] for _ in range(courses)]
    for course, need in needs:
        waiting[course] += 1
        unlocks[need].append(course)
    ready = [course for course in range(courses) if waiting[course] == 0]
    for course in ready:
        for later in unlocks[course]:
            waiting[later] -= 1
            if waiting[later] == 0:
                ready.append(later)
    return len(ready) == courses
```

## Time for a signal to reach everyone
Level: advanced
Function: signal_time(places: int, links: int[][], start: int) -> int

The places are numbered from 1. A link `a b t` carries a signal from `a` to `b` in `t` seconds, in that direction only. The signal starts at `start` and spreads along every link. Return the seconds until every place has it, or -1 if one never gets it.

Cases:
4, [[2, 1, 1], [2, 3, 1], [3, 4, 1]], 2 => 2
2, [[1, 2, 1]], 1 => 1
2, [[1, 2, 1]], 2 => -1
3, [[1, 2, 1], [2, 3, 2], [1, 3, 4]], 1 => 3
1, [], 1 => 0

Hint: You need the shortest time to every place, and the links have different times.
Hint: Always continue from the place with the smallest known time.
Approach: Dijkstra's algorithm. A heap gives the nearest place that is not final yet. The answer is the largest of the shortest times. Time O(links * log places). It needs times that are not negative.

```python
import heapq


def signal_time(places, links, start):
    out = {}
    for source, target, seconds in links:
        out.setdefault(source, []).append((target, seconds))
    times = {}
    heap = [(0, start)]
    while heap:
        time, place = heapq.heappop(heap)
        if place in times:
            continue
        times[place] = time
        for target, seconds in out.get(place, []):
            heapq.heappush(heap, (time + seconds, target))
    return max(times.values()) if len(times) == places else -1
```

## Change one word into another
Level: advanced
Function: word_steps(start: string, goal: string, words: string[]) -> int

In one step you change exactly one letter, and the new word must be in `words`. Return the number of words on the shortest way from `start` to `goal`, counting both ends, or 0 if there is no way. All words have the same length and small letters, and `start` differs from `goal`.

Cases:
"hit", "cog", ["hot", "dot", "dog", "lot", "log", "cog"] => 5
"hit", "cog", ["hot", "dot", "dog", "lot", "log"] => 0
"a", "c", ["a", "b", "c"] => 2
"cold", "warm", ["cord", "card", "ward", "warm", "word"] => 5

Hint: Words are places, and two words with one different letter are linked.
Approach: Breadth-first search finds the fewest steps when every step costs the same. For each word, try all 26 letters in each position and look the result up in a set. Time O(words * length * 26), plus the cost of building each word.

```python
def word_steps(start, goal, words):
    left = set(words)
    level, steps = [start], 1
    while level:
        reached = []
        for word in level:
            if word == goal:
                return steps
            for i in range(len(word)):
                for letter in "abcdefghijklmnopqrstuvwxyz":
                    near = word[:i] + letter + word[i + 1 :]
                    if near in left:
                        left.remove(near)
                        reached.append(near)
        level, steps = reached, steps + 1
    return 0
```
