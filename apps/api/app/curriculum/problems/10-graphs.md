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

## Fill an area with color
Level: basic
Function: fill_area(picture: int[][], row: int, column: int, color: int) -> int[][]

`picture` holds one color number per cell. The area of a cell is all cells with the same color that you can reach from it by moving up, down, left or right inside that color. Paint the whole area of the cell at `row` and `column` with `color`, and return the picture. Rows and columns are counted from 0.

Cases:
[[1, 1, 2], [2, 1, 2]], 0, 0, 7 => [[7, 7, 2], [2, 7, 2]]
[[3, 3], [3, 3]], 1, 1, 3 => [[3, 3], [3, 3]]
[[5]], 0, 0, 9 => [[9]]
[[1, 2, 1]], 0, 2, 4 => [[1, 2, 4]]
[[1, 0, 1], [0, 1, 0], [1, 0, 1]], 1, 1, 8 => [[1, 0, 1], [0, 8, 0], [1, 0, 1]]
[[0, 0, 0], [0, 1, 1], [0, 1, 0]], 2, 2, 5 => [[0, 0, 0], [0, 1, 1], [0, 1, 5]]
[[0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [1, 1, 1, 1, 1, 1, 1, 1, 1, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 1, 1, 1, 1, 1, 1, 1, 1, 1], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [1, 1, 1, 1, 1, 1, 1, 1, 1, 0]], 0, 0, 6 => [[6, 6, 6, 6, 6, 6, 6, 6, 6, 6], [6, 6, 6, 6, 6, 6, 6, 6, 6, 6], [6, 6, 6, 6, 6, 6, 6, 6, 6, 6], [1, 1, 1, 1, 1, 1, 1, 1, 1, 6], [6, 6, 6, 6, 6, 6, 6, 6, 6, 6], [6, 6, 6, 6, 6, 6, 6, 6, 6, 6], [6, 6, 6, 6, 6, 6, 6, 6, 6, 6], [6, 1, 1, 1, 1, 1, 1, 1, 1, 1], [6, 6, 6, 6, 6, 6, 6, 6, 6, 6], [6, 6, 6, 6, 6, 6, 6, 6, 6, 6], [6, 6, 6, 6, 6, 6, 6, 6, 6, 6], [1, 1, 1, 1, 1, 1, 1, 1, 1, 6]]

Hint: From a cell of the area, which cells do you look at next?
Hint: What happens if the new color is the same as the old one?
Approach: Start at the given cell, paint it, and go on from each neighbour that still has the old color. Painting a cell also marks it as visited. If the new color equals the old one, that mark does not work and the search never ends, so return at once. Time O(cells), memory O(cells) at worst. Your own stack avoids very deep recursion on large pictures.

```python
def fill_area(picture, row, column, color):
    old = picture[row][column]
    if old == color:
        return picture
    picture[row][column] = color
    stack = [(row, column)]
    while stack:
        r, c = stack.pop()
        for near_r, near_c in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
            if 0 <= near_r < len(picture) and 0 <= near_c < len(picture[0]):
                if picture[near_r][near_c] == old:
                    picture[near_r][near_c] = color
                    stack.append((near_r, near_c))
    return picture
```

## Can they phone each other
Level: basic
Function: same_network(phones: int, wires: int[][], questions: int[][]) -> int[]

The phones are numbered from 0. Each wire connects two phones in both directions, and calls can pass through other phones. For each question, a pair of phones, return 1 if a call between them is possible and 0 if not. A phone can always reach itself. There can be many questions.

Cases:
4, [[0, 1], [1, 2]], [[0, 2], [0, 3]] => [1, 0]
2, [], [[0, 1], [1, 1]] => [0, 1]
1, [], [] => []
3, [[0, 1], [0, 1], [1, 0]], [[1, 0], [2, 0]] => [1, 0]
6, [[4, 5], [0, 1], [2, 3], [1, 2]], [[0, 3], [3, 4], [5, 4]] => [1, 0, 1]
50, [[0, 2], [1, 3], [2, 4], [3, 5], [4, 6], [5, 7], [6, 8], [7, 9], [8, 10], [9, 11], [10, 12], [11, 13], [12, 14], [13, 15], [14, 16], [15, 17], [16, 18], [17, 19], [18, 20], [19, 21], [20, 22], [21, 23], [22, 24], [23, 25], [24, 26], [25, 27], [26, 28], [27, 29], [28, 30], [29, 31], [30, 32], [31, 33], [32, 34], [33, 35], [34, 36], [35, 37], [36, 38], [37, 39], [38, 40], [39, 41], [40, 42], [41, 43], [42, 44], [43, 45], [44, 46], [45, 47], [46, 48], [47, 49]], [[0, 48], [0, 49], [1, 49], [47, 2]] => [1, 0, 1, 0]

Hint: You do not need the route, only the group each phone belongs to.
Approach: Union find: every phone points to another phone of its group, and the last one in that chain stands for the group. A wire joins two groups by pointing one representative at the other. Two phones can talk if they have the same representative. Shortening the chains while you search makes each step almost O(1). Searching the network again for each question would cost O(phones + wires) every time.

```python
def same_network(phones, wires, questions):
    leader = list(range(phones))

    def find(phone):
        while leader[phone] != phone:
            leader[phone] = leader[leader[phone]]
            phone = leader[phone]
        return phone

    for first, second in wires:
        leader[find(first)] = find(second)
    return [int(find(first) == find(second)) for first, second in questions]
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

## A plan for all tasks
Level: intermediate
Function: task_plan(tasks: int, rules: int[][]) -> int[]

The tasks are numbered from 0. A rule `a b` means that task `a` must be done before task `b`. Return an order in which all tasks can be done. If several tasks are possible at some moment, always do the one with the smallest number. If no order fits all rules, return an empty list.

Cases:
4, [[2, 0], [0, 3]] => [1, 2, 0, 3]
2, [[0, 1], [1, 0]] => []
1, [] => [0]
3, [] => [0, 1, 2]
3, [[1, 1]] => []
6, [[4, 1], [4, 0], [5, 3], [2, 5], [0, 2]] => [4, 0, 1, 2, 5, 3]
4, [[3, 2], [2, 1], [1, 0], [3, 2]] => [3, 2, 1, 0]
40, [[6, 5], [11, 0], [12, 7], [17, 2], [18, 9], [19, 16], [23, 4], [24, 11], [25, 18], [26, 25], [29, 6], [30, 13], [31, 20], [32, 27], [34, 1], [35, 8], [36, 15], [37, 22], [38, 29], [39, 36]] => [3, 10, 12, 7, 14, 17, 2, 19, 16, 21, 23, 4, 24, 11, 0, 26, 25, 18, 9, 28, 30, 13, 31, 20, 32, 27, 33, 34, 1, 35, 8, 37, 22, 38, 29, 6, 5, 39, 36, 15]

Hint: Which tasks can be done first?
Hint: You always need the smallest of the tasks that are ready. What gives you that quickly?
Approach: Count for each task how many rules still block it. Put all free tasks in a min heap, take the smallest, and lower the count of the tasks behind it. A task whose count reaches zero is free. If tasks are left at the end, they form a circle and no order exists. Time O((tasks + rules) * log(tasks)), memory O(tasks + rules). Without the rule about the smallest number, a plain queue is enough.

```python
import heapq


def task_plan(tasks, rules):
    blocked = [0] * tasks
    unlocks = [[] for _ in range(tasks)]
    for before, after in rules:
        blocked[after] += 1
        unlocks[before].append(after)
    free = [task for task in range(tasks) if blocked[task] == 0]
    plan = []
    while free:
        task = heapq.heappop(free)
        plan.append(task)
        for after in unlocks[task]:
            blocked[after] -= 1
            if blocked[after] == 0:
                heapq.heappush(free, after)
    return plan if len(plan) == tasks else []
```

## Two tables without quarrels
Level: intermediate
Function: two_tables(guests: int, quarrels: int[][]) -> bool

The guests are numbered from 0. Each pair in `quarrels` names two different guests who must not sit at the same table. Return true if you can seat all the guests at two tables. A table may stay empty.

Cases:
4, [[0, 1], [1, 2], [2, 3]] => true
3, [[0, 1], [1, 2], [2, 0]] => false
1, [] => true
5, [[3, 4]] => true
6, [[0, 1], [2, 3], [3, 4], [4, 2]] => false
6, [[0, 3], [0, 4], [1, 3], [1, 5], [2, 4], [2, 5]] => true
41, [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 10], [10, 11], [11, 12], [12, 13], [13, 14], [14, 15], [15, 16], [16, 17], [17, 18], [18, 19], [19, 20], [20, 21], [21, 22], [22, 23], [23, 24], [24, 25], [25, 26], [26, 27], [27, 28], [28, 29], [29, 30], [30, 31], [31, 32], [32, 33], [33, 34], [34, 35], [35, 36], [36, 37], [37, 38], [38, 39], [39, 40], [40, 0]] => false
42, [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 10], [10, 11], [11, 12], [12, 13], [13, 14], [14, 15], [15, 16], [16, 17], [17, 18], [18, 19], [19, 20], [20, 21], [21, 22], [22, 23], [23, 24], [24, 25], [25, 26], [26, 27], [27, 28], [28, 29], [29, 30], [30, 31], [31, 32], [32, 33], [33, 34], [34, 35], [35, 36], [36, 37], [37, 38], [38, 39], [39, 40], [40, 41], [41, 0]] => true

Hint: Seat one guest. What does that decide for everyone they quarrel with?
Hint: Are all guests connected with each other?
Approach: Give one guest a table and give the other table to everyone they quarrel with, then go on from those guests. If two guests who quarrel end up at the same table, it is impossible, because there never was a real choice. Repeat this from each guest who has no table yet, since the groups can be separate. Time O(guests + quarrels), memory the same. The answer is false exactly when there is a circle with an odd number of guests.

```python
def two_tables(guests, quarrels):
    against = [[] for _ in range(guests)]
    for first, second in quarrels:
        against[first].append(second)
        against[second].append(first)
    table = [None] * guests
    for start in range(guests):
        if table[start] is not None:
            continue
        table[start] = 0
        stack = [start]
        while stack:
            guest = stack.pop()
            for other in against[guest]:
                if table[other] is None:
                    table[other] = 1 - table[guest]
                    stack.append(other)
                elif table[other] == table[guest]:
                    return False
    return True
```

## The pipe that was not needed
Level: intermediate
Function: extra_pipe(pipes: int[][]) -> int[]

Pipes between houses are built one after the other. Each pipe connects two different houses, given by their numbers, which are zero or more. Return the first pipe whose two houses were already connected before it was built, directly or through other houses. Return an empty list if there is none.

Cases:
[[1, 2], [2, 3], [3, 1], [1, 4]] => [3, 1]
[[5, 6], [7, 8]] => []
[] => []
[[4, 9], [9, 4]] => [9, 4]
[[0, 1], [2, 3], [1, 2], [4, 5], [5, 0], [3, 4]] => [3, 4]
[[10, 20], [30, 40], [20, 30], [50, 60], [40, 10], [60, 50]] => [40, 10]
[[1, 2], [1, 3], [2, 4], [2, 5], [3, 6], [3, 7], [4, 8], [4, 9], [5, 10], [5, 11], [6, 12], [6, 13], [7, 14], [7, 15], [8, 16], [8, 17], [9, 18], [9, 19], [10, 20], [10, 21], [11, 22], [11, 23], [12, 24], [12, 25], [13, 26], [13, 27], [14, 28], [14, 29], [15, 30], [15, 31], [16, 32], [16, 33], [17, 34], [17, 35], [18, 36], [18, 37], [19, 38], [19, 39], [39, 25]] => [39, 25]
[[7, 8], [7, 9], [7, 10], [7, 11], [7, 12], [7, 13], [7, 14], [7, 15], [7, 16], [7, 17], [7, 18], [7, 19], [7, 20], [7, 21], [7, 22], [7, 23], [7, 24], [7, 25], [7, 26], [7, 27], [7, 28], [7, 29], [7, 30], [7, 31], [7, 32], [7, 33], [7, 34], [7, 35], [7, 36], [7, 37], [7, 38], [7, 39], [7, 40], [7, 41], [7, 42], [7, 43], [7, 44], [7, 45], [7, 46], [7, 47], [7, 48], [7, 49]] => []

Hint: Before you add a pipe, you want to know if its houses are in the same group.
Approach: Keep the groups of connected houses with union find. A pipe between two different groups joins them. A pipe inside one group closes a circle, and the first of those is the answer. Each step is almost O(1), so the time is close to O(pipes) and the memory O(houses). Searching the network again before each pipe would take O(pipes^2).

```python
def extra_pipe(pipes):
    leader = {}

    def find(house):
        leader.setdefault(house, house)
        while leader[house] != house:
            leader[house] = leader[leader[house]]
            house = leader[house]
        return house

    for first, second in pipes:
        first_group, second_group = find(first), find(second)
        if first_group == second_group:
            return [first, second]
        leader[first_group] = second_group
    return []
```

## Rain to both lakes
Level: intermediate
Function: both_lakes(heights: int[][]) -> int[][]

`heights` is a map of the land. One lake touches the whole top edge and the whole left edge. The other lake touches the whole bottom edge and the whole right edge. Water flows from a cell to a neighbour above, below, left or right if that neighbour is not higher. From an edge cell it also flows into the lake there. Return all cells from which water can reach both lakes, as pairs of row and column, sorted by row and then by column. The map has at least one cell.

Cases:
[[1, 2], [4, 3]] => [[0, 1], [1, 0], [1, 1]]
[[9, 1, 9], [1, 1, 1], [9, 1, 9]] => [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2], [2, 0], [2, 1], [2, 2]]
[[5]] => [[0, 0]]
[[3, 1, 2]] => [[0, 0], [0, 1], [0, 2]]
[[3, 3, 3], [3, 0, 3], [3, 3, 3]] => [[0, 0], [0, 1], [0, 2], [1, 0], [1, 2], [2, 0], [2, 1], [2, 2]]
[[1, 2, 3], [8, 9, 4], [7, 6, 5]] => [[0, 2], [1, 0], [1, 1], [1, 2], [2, 0], [2, 1], [2, 2]]
[[1, 5, 1], [5, 9, 5], [1, 5, 1]] => [[0, 1], [0, 2], [1, 0], [1, 1], [1, 2], [2, 0], [2, 1]]
[[0, 5, 10, 4, 9, 3, 8, 2, 7], [7, 1, 6, 0, 5, 10, 4, 9, 3], [3, 8, 2, 7, 1, 6, 0, 5, 10], [10, 4, 9, 3, 8, 2, 7, 1, 6], [6, 0, 5, 10, 4, 9, 3, 8, 2], [2, 7, 1, 6, 0, 5, 10, 4, 9], [9, 3, 8, 2, 7, 1, 6, 0, 5], [5, 10, 4, 9, 3, 8, 2, 7, 1], [1, 6, 0, 5, 10, 4, 9, 3, 8]] => [[0, 8], [1, 7], [6, 0], [7, 0], [7, 1], [8, 0], [8, 1]]

Hint: Starting from every cell repeats a lot of work. Can you start from the lakes?
Hint: Walk uphill from each lake. Which cells are the answer then?
Approach: Turn the flow around. Start from all cells at the edge of one lake and climb to neighbours that are not lower. All cells you reach can drain into that lake. Do the same for the other lake and keep the cells found both times. Two searches cost O(cells) time and memory, while a search from each cell costs O(cells^2). Flat ground counts in both directions, so test for lower and not for lower or equal.

```python
def both_lakes(heights):
    rows, columns = len(heights), len(heights[0])

    def climb(starts):
        reached = set(starts)
        stack = list(reached)
        while stack:
            r, c = stack.pop()
            for near in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
                near_r, near_c = near
                if near in reached or not (0 <= near_r < rows and 0 <= near_c < columns):
                    continue
                if heights[near_r][near_c] >= heights[r][c]:
                    reached.add(near)
                    stack.append(near)
        return reached

    top_left = [(0, c) for c in range(columns)] + [(r, 0) for r in range(rows)]
    bottom_right = [(rows - 1, c) for c in range(columns)]
    bottom_right += [(r, columns - 1) for r in range(rows)]
    return [list(cell) for cell in sorted(climb(top_left) & climb(bottom_right))]
```

## Roads for the smallest budget
Level: intermediate
Function: road_budget(villages: int, offers: int[][]) -> int

The villages are numbered from 0. An offer `a b cost` means that a road between two villages can be built for that cost. Choose offers so that every village can be reached from every other one, and return the smallest total cost. Return -1 if it is impossible. A single village needs no road. Costs are zero or more.

Cases:
4, [[0, 1, 4], [1, 2, 3], [0, 2, 1], [2, 3, 6]] => 10
3, [[0, 1, 5]] => -1
1, [] => 0
2, [[0, 1, 9], [1, 0, 4]] => 4
2, [] => -1
5, [[0, 1, 1], [1, 2, 1], [2, 0, 1], [3, 4, 1]] => -1
5, [[0, 1, 2], [1, 2, 2], [2, 3, 2], [3, 4, 2], [4, 0, 2], [0, 2, 1]] => 7
25, [[0, 1, 0], [1, 2, 13], [2, 5, 9], [3, 10, 5], [4, 17, 1], [5, 1, 14], [6, 12, 10], [7, 0, 6], [8, 15, 2], [9, 7, 15], [10, 1, 11], [11, 22, 7], [12, 20, 3], [13, 20, 16], [14, 22, 12], [15, 1, 8], [16, 7, 4], [17, 15, 0], [18, 0, 13], [19, 12, 9], [20, 1, 5], [21, 17, 1], [22, 10, 14], [23, 5, 10], [24, 2, 6], [0, 1, 20], [1, 2, 21], [2, 3, 22], [3, 4, 20], [4, 5, 21], [5, 6, 22], [6, 7, 20], [7, 8, 21], [8, 9, 22], [9, 10, 20], [10, 11, 21], [11, 12, 22], [12, 13, 20], [13, 14, 21], [14, 15, 22], [15, 16, 20], [16, 17, 21], [17, 18, 22], [18, 19, 20], [19, 20, 21], [20, 21, 22], [21, 22, 20], [22, 23, 21], [23, 24, 22]] => 180

Hint: The cheapest road of all is always safe to take. Which road is the next safe one?
Approach: Sort the offers by cost and take each one that joins two separate groups of villages, using union find to test that. An offer inside one group would only close a circle, so it never helps. The result is complete after villages - 1 roads. Taking the cheapest road between two groups is safe, because any other plan could swap it in without costing more. Time O(m log m) for m offers, memory O(villages).

```python
def road_budget(villages, offers):
    leader = list(range(villages))

    def find(village):
        while leader[village] != village:
            leader[village] = leader[leader[village]]
            village = leader[village]
        return village

    total, groups = 0, villages
    for first, second, cost in sorted(offers, key=lambda offer: offer[2]):
        first_group, second_group = find(first), find(second)
        if first_group != second_group:
            leader[first_group] = second_group
            total += cost
            groups -= 1
    return total if groups == 1 else -1
```

## The cheapest trip with few trains
Level: intermediate
Function: cheapest_trip(cities: int, trains: int[][], start: int, goal: int, rides: int) -> int

The cities are numbered from 0. A train `a b price` goes from city `a` to city `b` in that direction only. Return the lowest total price to get from `start` to `goal` with at most `rides` trains, or -1 if that is impossible. If `start` equals `goal`, the price is 0. Prices are zero or more.

Cases:
4, [[0, 1, 10], [1, 2, 10], [2, 3, 10], [0, 3, 90]], 0, 3, 3 => 30
4, [[0, 1, 10], [1, 2, 10], [2, 3, 10], [0, 3, 90]], 0, 3, 2 => 90
2, [[1, 0, 5]], 0, 1, 4 => -1
3, [[0, 1, 5]], 2, 2, 0 => 0
3, [[0, 1, 1], [1, 2, 1], [0, 2, 1]], 0, 2, 0 => -1
4, [[0, 1, 1], [1, 2, 1], [0, 2, 5], [2, 3, 1]], 0, 3, 2 => 6
22, [[0, 1, 1], [0, 2, 4], [0, 5, 25], [1, 2, 1], [1, 3, 4], [1, 6, 25], [2, 3, 1], [2, 4, 4], [2, 7, 25], [3, 4, 1], [3, 5, 4], [3, 8, 25], [4, 5, 1], [4, 6, 4], [4, 9, 25], [5, 6, 1], [5, 7, 4], [5, 10, 25], [6, 7, 1], [6, 8, 4], [6, 11, 25], [7, 8, 1], [7, 9, 4], [7, 12, 25], [8, 9, 1], [8, 10, 4], [8, 13, 25], [9, 10, 1], [9, 11, 4], [9, 14, 25], [10, 11, 1], [10, 12, 4], [10, 15, 25], [11, 12, 1], [11, 13, 4], [11, 16, 25], [12, 13, 1], [12, 14, 4], [12, 17, 25], [13, 14, 1], [13, 15, 4], [13, 18, 25], [14, 15, 1], [14, 16, 4], [14, 19, 25], [15, 16, 1], [15, 17, 4], [15, 20, 25], [16, 17, 1], [16, 18, 4], [16, 21, 25], [17, 18, 1], [17, 19, 4], [18, 19, 1], [18, 20, 4], [19, 20, 1], [19, 21, 4], [20, 21, 1]], 0, 21, 9 => 57

Hint: The cheapest way to a city may use too many trains. So what do you have to store per round?
Hint: How do you get the best prices with r rides from those with r - 1 rides?
Approach: Do as many rounds as rides are allowed. In each round, look at every train and see if it improves the price of its goal city, but read only prices of the round before. Without that copy, one round could use several trains in a row. Time O(rides * trains), memory O(cities). A plain search that finishes each city at its lowest price is wrong here, because a more expensive way with fewer trains may be the only one that still gets to the goal.

```python
def cheapest_trip(cities, trains, start, goal, rides):
    prices = [float("inf")] * cities
    prices[start] = 0
    for _ in range(rides):
        before = prices[:]
        for source, target, price in trains:
            prices[target] = min(prices[target], before[source] + price)
    return prices[goal] if prices[goal] < float("inf") else -1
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

## The easiest way over the hills
Level: advanced
Function: easiest_way(heights: int[][]) -> int

You walk from the top left cell to the bottom right cell, moving up, down, left or right. The effort of a way is the largest difference in height between two cells that follow each other on it. Return the smallest effort of all ways. The map has at least one cell, and one cell alone has effort 0.

Cases:
[[1, 5, 5], [2, 9, 6], [3, 4, 5]] => 1
[[1, 7], [4, 6]] => 3
[[8]] => 0
[[3, 3, 3]] => 0
[[0, 100, 0]] => 100
[[1, 9, 1, 1, 1], [1, 9, 1, 9, 1], [1, 1, 1, 9, 1]] => 0
[[10, 8, 9], [1, 2, 8], [3, 4, 7]] => 2
[[0, 7, 14, 21, 5, 12, 19, 3, 10, 17], [3, 11, 19, 4, 12, 20, 5, 13, 21, 6], [12, 21, 7, 16, 2, 11, 20, 6, 15, 1], [4, 14, 1, 11, 21, 8, 18, 5, 15, 2], [2, 13, 1, 12, 0, 11, 22, 10, 21, 9], [6, 18, 7, 19, 8, 20, 9, 21, 10, 22], [16, 6, 19, 9, 22, 12, 2, 15, 5, 18], [9, 0, 14, 5, 19, 10, 1, 15, 6, 20], [8, 0, 15, 7, 22, 14, 6, 21, 13, 5], [13, 6, 22, 15, 8, 1, 17, 10, 3, 19]] => 14

Hint: This is a shortest way question, but the cost of a way is a maximum and not a sum.
Hint: Always continue from the cell with the smallest effort so far.
Approach: Use Dijkstra's algorithm with a min heap. The effort to a neighbour is the larger of the effort so far and the height difference of the step. It never gets smaller along a way, so the first time a cell leaves the heap, its effort is final. Time O(cells * log(cells)), memory O(cells). Another good answer: binary search the effort and test each value with a simple search.

```python
import heapq


def easiest_way(heights):
    rows, columns = len(heights), len(heights[0])
    done = set()
    heap = [(0, 0, 0)]
    while heap:
        effort, r, c = heapq.heappop(heap)
        if (r, c) == (rows - 1, columns - 1):
            return effort
        if (r, c) in done:
            continue
        done.add((r, c))
        for near_r, near_c in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
            if 0 <= near_r < rows and 0 <= near_c < columns:
                step = abs(heights[near_r][near_c] - heights[r][c])
                heapq.heappush(heap, (max(effort, step), near_r, near_c))
```

## Through the maze with a hammer
Level: advanced
Function: hammer_maze(maze: string[], hits: int) -> int

In `maze`, `.` is free and `#` is a wall. You walk from the top left cell to the bottom right cell, moving up, down, left or right. With one hit of your hammer you can enter a wall cell, and you have `hits` hits in total. Return the smallest number of moves, or -1 if you cannot get there. The first and the last cell are free. All rows have the same length, and there is at least one cell.

Cases:
["..#.", "#.#.", "#..."], 0 => 5
[".#.", ".##", "..."], 0 => 4
[".#", "#."], 0 => -1
[".#", "#."], 1 => 2
["."], 3 => 0
[".....", "####.", ".....", ".####", "....."], 1 => 8
[".........", "########.", ".........", ".########", "........."], 0 => 28
[".#.#.#.#.#.", "###########", ".#.#.#.#.#."], 6 => 12

Hint: Arriving at a cell with hits left is not the same as arriving there with none.
Hint: What exactly is a place in your search, if the position alone is not enough?
Approach: Breadth-first search over pairs of a cell and the hits that are left. The first time the goal comes up, the number of moves is the smallest. Marking only cells as visited is wrong, because a longer way to a cell with more hits left may be the one that gets through. Time and memory O(cells * hits). As a shortcut, skip a cell if you have already been there with at least as many hits.

```python
def hammer_maze(maze, hits):
    rows, columns = len(maze), len(maze[0])
    most_left = {(0, 0): hits}
    level, moves = [(0, 0, hits)], 0
    while level:
        reached = []
        for r, c, left in level:
            if (r, c) == (rows - 1, columns - 1):
                return moves
            for near_r, near_c in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
                if not (0 <= near_r < rows and 0 <= near_c < columns):
                    continue
                rest = left - (maze[near_r][near_c] == "#")
                if rest > most_left.get((near_r, near_c), -1):
                    most_left[near_r, near_c] = rest
                    reached.append((near_r, near_c, rest))
        level, moves = reached, moves + 1
    return -1
```

## The alphabet of an old language
Level: advanced
Function: old_alphabet(words: string[]) -> string

An old language uses some of our lowercase letters in an unknown order. `words` lists some of its words, sorted by that alphabet. As in a normal dictionary, a word comes before a longer word that starts with it. Return the letters that appear in `words` in the order of the old alphabet. If several orders fit, return the one that comes first in our alphabet. If no order fits, return an empty string.

Cases:
["ca", "cb", "ab"] => "cab"
["x", "y", "x"] => ""
["dog"] => "dgo"
["abc", "ab"] => ""
["kk", "kk"] => "k"
["wa", "wb", "zc", "zd", "za"] => "cdabwz"
["mt", "mr", "ar", "ak", "tk", "rk"] => "matrk"
["zy", "zx", "yx", "yw", "xw", "xv"] => "zyxwv"

Hint: Compare two neighbouring words. What does the first difference tell you, and what do the letters after it tell you?
Hint: You get rules of the form "this letter comes before that one". You know how to order such rules.
Approach: From each pair of neighbouring words, only the first different letter gives a rule. If there is no difference and the first word is longer, the list is wrong. Then sort the letters by these rules, always taking the smallest letter that is free, with a heap. If letters are left over, the rules form a circle. Time O(total letters + rules * log 26). Letters without any rule must still appear in the answer.

```python
import heapq


def old_alphabet(words):
    later = {letter: set() for word in words for letter in word}
    for first, second in zip(words, words[1:]):
        for before, after in zip(first, second):
            if before != after:
                later[before].add(after)
                break
        else:
            if len(first) > len(second):
                return ""
    blocked = dict.fromkeys(later, 0)
    for followers in later.values():
        for letter in followers:
            blocked[letter] += 1
    free = [letter for letter in later if blocked[letter] == 0]
    heapq.heapify(free)
    order = ""
    while free:
        letter = heapq.heappop(free)
        order += letter
        for after in later[letter]:
            blocked[after] -= 1
            if blocked[after] == 0:
                heapq.heappush(free, after)
    return order if len(order) == len(later) else ""
```

## Bridges that must not fail
Level: advanced
Function: weak_bridges(islands: int, bridges: int[][]) -> int[][]

The islands are numbered from 0, and each bridge connects two different islands in both directions. No two islands have more than one bridge between them. A bridge is weak if losing it alone would cut some island off from another one it could reach before. Return all weak bridges, each with the smaller island first, sorted by the first and then the second island.

Cases:
5, [[0, 1], [1, 2], [2, 3], [3, 0], [4, 2]] => [[2, 4]]
3, [[0, 1], [2, 1]] => [[0, 1], [1, 2]]
1, [] => []
4, [[0, 1], [1, 2], [2, 3], [3, 0]] => []
5, [[1, 0], [4, 3]] => [[0, 1], [3, 4]]
6, [[0, 1], [1, 2], [2, 0], [3, 4], [4, 5], [5, 3], [1, 4]] => [[1, 4]]
30, [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 10], [10, 11], [11, 12], [12, 13], [13, 14], [14, 15], [15, 16], [16, 17], [17, 18], [18, 19], [19, 20], [20, 21], [21, 22], [22, 23], [23, 24], [24, 25], [25, 26], [26, 27], [27, 28], [28, 29], [3, 9], [8, 17], [20, 29]] => [[0, 1], [1, 2], [2, 3], [17, 18], [18, 19], [19, 20]]

Hint: A bridge is not weak if there is another way around it. How could a depth-first walk notice such a way?
Hint: Number the islands in the order you find them. How far back can you get from below a bridge?
Approach: Walk depth-first and number the islands in the order of discovery. For each island, work out the smallest number that its part of the walk can reach with one extra bridge. When you go from a to b and nothing below b reaches a or anything earlier, the bridge a b is weak. Time O(islands + bridges), memory the same. Do not count the bridge you came over as a way back. Removing each bridge and searching again would take O(bridges * (islands + bridges)).

```python
def weak_bridges(islands, bridges):
    near = [[] for _ in range(islands)]
    for first, second in bridges:
        near[first].append(second)
        near[second].append(first)
    found = [None] * islands
    weak = []
    clock = 0

    def walk(island, parent):
        nonlocal clock
        found[island] = lowest = clock
        clock += 1
        for other in near[island]:
            if other == parent:
                continue
            if found[other] is not None:
                lowest = min(lowest, found[other])
                continue
            below = walk(other, island)
            lowest = min(lowest, below)
            if below > found[island]:
                weak.append(sorted((island, other)))
        return lowest

    for island in range(islands):
        if found[island] is None:
            walk(island, None)
    return sorted(weak)
```
