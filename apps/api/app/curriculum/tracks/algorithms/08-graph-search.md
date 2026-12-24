---
title: Graph search and ordering
level: intermediate
---

## Breadth first search and fewest steps
A **graph** is a set of **nodes** and a set of **edges** between them. Cities and roads, people and friendships, web pages and links, and squares of a board and the moves between them are all graphs. In a **directed** graph an edge goes one way, in an **undirected** one it goes both ways. We write V for the number of nodes and E for the number of edges.

The usual form in code is an **adjacency list**: a dictionary or a list that gives the neighbors of each node. It needs O(V + E) memory. A matrix of V by V entries answers "is there an edge from a to b" in O(1), but needs O(V²) memory, so it only suits small or very dense graphs.

### The algorithm

**Breadth first search**, BFS, visits the start, then all nodes one step away, then all nodes two steps away, and so on. A queue makes this happen: nodes leave in the order in which they entered.

```python
from collections import defaultdict, deque


def distances(edges, start):
    neighbors = defaultdict(list)
    for a, b in edges:
        neighbors[a].append(b)
        neighbors[b].append(a)
    distance = {start: 0}
    queue = deque([start])
    while queue:
        node = queue.popleft()
        for other in neighbors[node]:
            if other not in distance:
                distance[other] = distance[node] + 1
                queue.append(other)
        print("took", node, "queue", list(queue))
    return distance


edges = [("A", "B"), ("A", "C"), ("B", "D"), ("C", "D"), ("D", "E")]
print(distances(edges, "A"))
```

Output:
```text
took A queue ['B', 'C']
took B queue ['C', 'D']
took C queue ['D']
took D queue ['E']
took E queue []
{'A': 0, 'B': 1, 'C': 1, 'D': 2, 'E': 3}
```

The dictionary `distance` is also the record of visited nodes. D is reached from B first. When C is handled, D is already known and is not added again. Each node enters the queue once, and each edge is looked at from both ends, so the time is O(V + E).

### Why the first visit is the shortest way

At any moment, the queue holds nodes of distance d, followed by nodes of distance d + 1, and nothing else. So nodes leave in order of their distance. When a node is found for the first time, it is found from a node with the smallest possible distance. This only holds when every edge counts as one step. With different lengths, a way with more edges can be shorter, and you need Dijkstra's algorithm.

Mark a node when you **put it into** the queue, not when you take it out. If you wait, several neighbors add the same node before it is taken out. The result stays right, but the queue can grow very large.

### Return the path

Store for each node the node from which it was found, its **parent**. At the goal, follow the parents back and reverse the list.

```python
from collections import deque


def path_in_maze(maze):
    cells = {(r, c): v for r, row in enumerate(maze) for c, v in enumerate(row)}
    start = next(cell for cell, v in cells.items() if v == "S")
    parent = {start: None}
    queue = deque([start])
    while queue:
        r, c = cell = queue.popleft()
        if cells[cell] == "G":
            path = []
            while cell:
                path.append(cell)
                cell = parent[cell]
            return path[::-1]
        for other in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
            if cells.get(other, "#") != "#" and other not in parent:
                parent[other] = cell
                queue.append(other)
    return None


print(path_in_maze(["S.#", ".##", "..G"]))
```

Output:
```text
[(0, 0), (1, 0), (2, 0), (2, 1), (2, 2)]
```

A grid is a graph without an edge list. The neighbors are computed when they are needed. `cells.get(other, "#")` treats everything outside the maze as a wall, so no border checks are necessary. For large grids, compare row and column numbers instead of building a dictionary.

### Level by level

Sometimes you need whole levels, for example the nodes of a tree row by row, or the number of rounds. Take exactly as many nodes from the queue as it holds at the beginning of the round: `for _ in range(len(queue))`. Then everything that is in the queue afterwards belongs to the next level.

### Many starts at once

Rotten fruit makes its neighbors in a grid rot, one step per minute. After how many minutes is everything rotten? Starting a BFS from each rotten fruit would be slow. Put **all** starts into the queue with distance 0. The search then spreads from all of them at the same time, and each cell gets the distance to its nearest start.

```python
from collections import deque


def minutes_to_rot(grid):
    fresh, queue = set(), deque()
    for r, row in enumerate(grid):
        for c, value in enumerate(row):
            if value == 2:
                queue.append((r, c, 0))
            elif value == 1:
                fresh.add((r, c))
    minute = 0
    while queue:
        r, c, minute = queue.popleft()
        for other in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
            if other in fresh:
                fresh.remove(other)
                queue.append((*other, minute + 1))
    return None if fresh else minute


print(minutes_to_rot([[2, 1, 1], [1, 1, 0], [0, 1, 1]]))
print(minutes_to_rot([[2, 0, 1]]))
```

Output:
```text
4
None
```

This **multi-source BFS** solves "distance to the nearest exit, hospital or zero" for all cells in one pass. If the question is about many starts and one kind of goal, begin at the goals.

### Exercise

A knight on an unlimited chess board jumps two squares in one direction and one square to the side. Write `knight_moves(x, y)`, the fewest jumps from (0, 0) to (x, y). `knight_moves(2, 1)` is 1 and `knight_moves(1, 1)` is 2.

### Solution

```python
from collections import deque


def knight_moves(x, y):
    jumps = [(1, 2), (2, 1), (-1, 2), (-2, 1), (1, -2), (2, -1), (-1, -2), (-2, -1)]
    distance = {(0, 0): 0}
    queue = deque([(0, 0)])
    while queue:
        a, b = queue.popleft()
        if (a, b) == (x, y):
            return distance[(a, b)]
        for da, db in jumps:
            other = (a + da, b + db)
            if other not in distance:
                distance[other] = distance[(a, b)] + 1
                queue.append(other)


print(knight_moves(2, 1), knight_moves(1, 1), knight_moves(5, 5))
```

Output:
```text
1 2 4
```

Squares are nodes and jumps are edges of equal length, so BFS fits. The board has no end, but BFS reaches the goal after a limited number of levels, so the loop ends.

### Key points

- Store graphs as adjacency lists: O(V + E) memory and time for a search.
- BFS visits nodes in order of their number of steps, so the first visit is the shortest way.
- Mark nodes when they enter the queue.
- Keep parents to rebuild the path.
- Put all starts into the queue at once to get the distance to the nearest start.

### Questions

Question: Why does BFS find shortest paths only when all edges count the same?
Answer: BFS visits nodes in order of the number of edges. If edges have different lengths, a path with three short edges can be shorter than one long edge, but BFS reaches the node over the long edge first and keeps that. Dijkstra's algorithm orders nodes by real distance.

Question: What happens if you mark a node as visited when it leaves the queue and not when it enters?
Answer: Several neighbors can add the same node before it is taken out. The distances are still right if you skip repeats, but the queue may hold many copies, up to one per edge, which costs time and memory.

Question: For every cell of a map you need the distance to the nearest shop, and there are many shops. How do you do it?
Answer: Run one BFS with all shops in the queue at distance 0. The search spreads from all shops together, and the first time a cell is reached is the distance to its nearest shop. The cost is one pass over the map and does not depend on the number of shops.

Question: When do you choose an adjacency matrix over adjacency lists?
Answer: When the graph is small or almost every pair is connected, or when you often ask whether one specific edge exists. The matrix always takes O(V²) memory, and visiting the neighbors of one node takes O(V).

## Depth first search, components and cycles
**Depth first search**, DFS, follows one path as far as possible, then goes back to the last node with an unused edge and tries that one. It uses recursion or a stack instead of a queue. It does not find shortest paths. It is the right tool for questions about structure: which nodes belong together, whether there is a cycle, and in which order things can be done.

```python
def reachable(neighbors, start):
    seen, order = {start}, []

    def visit(node):
        order.append(node)
        for other in neighbors[node]:
            if other not in seen:
                seen.add(other)
                visit(other)

    visit(start)
    return order


graph = {"A": ["B", "C"], "B": ["D"], "C": ["D"], "D": ["B"], "E": ["A"]}
print(reachable(graph, "A"))
```

Output:
```text
['A', 'B', 'D', 'C']
```

Every node is visited once, and every edge is looked at once, so the time is O(V + E), like BFS. The set of visited nodes is what stops the search in the cycle B, D, B.

### Connected components

In an undirected graph, a **connected component** is a group of nodes that can all reach each other. One search finds the whole component of its start. So loop over all nodes, and start a new search at each node that is still unseen. The number of searches is the number of components.

Counting islands in a grid is the same task. Land cells are nodes, and neighbors are land cells next to each other. This version uses its own stack, so a very large island is no problem for the recursion limit.

```python
def island_sizes(grid):
    land = {
        (r, c) for r, row in enumerate(grid) for c, v in enumerate(row) if v == "x"
    }
    sizes = []
    while land:
        stack, size = [land.pop()], 0
        while stack:
            r, c = stack.pop()
            size += 1
            for cell in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
                if cell in land:
                    land.remove(cell)
                    stack.append(cell)
        sizes.append(size)
    return sorted(sizes)


print(island_sizes(["xx..x", "x...x", "..x..", "...xx"]))
```

Output:
```text
[1, 2, 2, 3]
```

Removing a cell from `land` is the visited mark. If connections arrive one after another and you must answer after each one, use **union-find** instead, which is part of a later lesson.

A useful trick is to search from the border. To find land that is completely surrounded by water, or regions that are closed on all sides, first remove everything that is connected to the border. What remains is the answer.

### Cycles in an undirected graph

If the search meets a node that was already seen, and it is not the node that you just came from, there is a cycle. The exception is needed because every undirected edge can be walked back. There is also a counting argument: a connected graph with V nodes has no cycle exactly when it has V - 1 edges. Such a graph is a **tree**. So "is this graph a tree" means V - 1 edges and one component.

### Cycles in a directed graph

Here "already seen" is not enough. In the graph A to B, A to C, B to D, C to D, the node D is seen twice, but there is no cycle. What matters is whether the node is still **open**, that is, on the path from the start to the current node. Use three states, often called colors: unseen, open, done.

```python
def find_cycle(neighbors):
    state, path = {}, []

    def visit(node):
        state[node] = "open"
        path.append(node)
        for other in neighbors[node]:
            if state.get(other) == "open":
                return path[path.index(other):]
            if other not in state:
                cycle = visit(other)
                if cycle:
                    return cycle
        path.pop()
        state[node] = "done"
        return None

    for node in neighbors:
        if node not in state:
            cycle = visit(node)
            if cycle:
                return cycle
    return None


print(find_cycle({"A": ["B", "C"], "B": ["D"], "C": ["D"], "D": []}))
print(find_cycle({"A": ["B"], "B": ["C"], "C": ["D"], "D": ["B"]}))
```

Output:
```text
None
['B', 'C', 'D']
```

An edge to an open node is called a **back edge**, and there is a cycle exactly when one exists. A node that is done has been searched completely, and it was not part of a cycle, so you never need to enter it again.

### Two groups without inner edges

Can you split people into two teams so that nobody is in a team with someone they dislike? Give the first person team 0, all neighbors team 1, their neighbors team 0, and so on. If an edge connects two people of the same team, it is impossible. A graph that can be split is called **bipartite**. This is true exactly when it has no cycle of odd length.

```python
def two_teams(people, dislikes):
    neighbors = {person: [] for person in people}
    for a, b in dislikes:
        neighbors[a].append(b)
        neighbors[b].append(a)
    team = {}
    for first in people:
        if first in team:
            continue
        team[first] = 0
        stack = [first]
        while stack:
            person = stack.pop()
            for other in neighbors[person]:
                if other not in team:
                    team[other] = 1 - team[person]
                    stack.append(other)
                elif team[other] == team[person]:
                    return None
    return team


print(two_teams("abcd", ["ab", "bc", "cd"]), two_teams("abc", ["ab", "bc", "ca"]))
```

Output:
```text
{'a': 0, 'b': 1, 'c': 0, 'd': 1} None
```

The outer loop matters because the graph may have several components. Forgetting it is a very common mistake in all graph problems.

### BFS or DFS

| Question | Choice |
|---|---|
| fewest steps, nearest target | BFS |
| levels of a tree | BFS |
| which nodes can be reached, components | both |
| cycle, order of tasks, path with conditions | DFS |
| very deep graph | BFS, or DFS with your own stack |
| very wide graph, answer deep inside | DFS needs less memory |

### Exercise

A computer network has n computers, numbered from 0, and a list of cables between two computers. You may move cables. Write `cables_to_move(n, cables)`, the smallest number of cables to move so that all computers are connected, or None if there are too few cables. `cables_to_move(4, [(0, 1), (0, 2), (1, 2)])` returns 1.

### Solution

```python
def cables_to_move(n, cables):
    if len(cables) < n - 1:
        return None
    neighbors = [[] for _ in range(n)]
    for a, b in cables:
        neighbors[a].append(b)
        neighbors[b].append(a)
    seen, components = set(), 0
    for start in range(n):
        if start in seen:
            continue
        components += 1
        seen.add(start)
        stack = [start]
        while stack:
            for other in neighbors[stack.pop()]:
                if other not in seen:
                    seen.add(other)
                    stack.append(other)
    return components - 1


print(cables_to_move(4, [(0, 1), (0, 2), (1, 2)]), cables_to_move(4, [(0, 1)]))
```

Output:
```text
1 None
```

Each moved cable can join two components, so you need components - 1 moves. With at least n - 1 cables there are always enough spare ones, because a component of m computers needs only m - 1 cables.

### Key points

- DFS and BFS both cost O(V + E). DFS answers questions about structure.
- Loop over all nodes as starts, because a graph can have several components.
- Undirected cycle: a seen neighbor that is not the parent. Directed cycle: a neighbor that is still open.
- A connected graph with V - 1 edges is a tree.
- Two colors work exactly when there is no cycle of odd length.

### Questions

Question: Why do you need three states to find a cycle in a directed graph?
Answer: A node can be reached by two different paths without a cycle. Only an edge to a node that is still open, which means on the current path, closes a cycle. A node that is done was fully searched and leads to no cycle.

Question: How do you count the islands in a grid, and what does it cost?
Answer: Go over all cells. At each land cell that is not visited, start a search that marks the whole island, and add one to the count. Every cell is visited a constant number of times, so the cost is O(rows * columns).

Question: How do you check whether an undirected graph is a tree?
Answer: Check that it has exactly V - 1 edges and that one search from any node reaches all nodes. With V - 1 edges and full connection there cannot be a cycle.

Question: Your recursive DFS fails on a grid with a million land cells. What do you change?
Answer: The recursion can become as deep as the number of cells, which is over the recursion limit. Use a loop with an explicit stack, or BFS with a queue. Marking a cell when you push it keeps the stack small.

## Topological order for dependent tasks
Build steps, courses and database changes depend on each other. A **topological order** lists all nodes of a directed graph so that every edge goes from an earlier to a later node: each task comes after everything that it needs. Such an order exists exactly when the graph has no cycle. A directed graph without cycles is called a **DAG**, short for directed acyclic graph.

### Take what is ready

Count for each task how many needed tasks are still open. This number is the **in-degree**, the number of incoming edges. Tasks with zero can start. When a task is done, reduce the number of every task that waits for it. This method is known as Kahn's algorithm.

```python
from collections import deque


def task_order(needs):
    waiting = {task: [] for task in needs}
    open_count = {task: len(before) for task, before in needs.items()}
    for task, before in needs.items():
        for needed in before:
            waiting[needed].append(task)
    ready = deque(task for task, count in open_count.items() if count == 0)
    order = []
    while ready:
        task = ready.popleft()
        order.append(task)
        for other in waiting[task]:
            open_count[other] -= 1
            if open_count[other] == 0:
                ready.append(other)
    return order if len(order) == len(needs) else None


steps = {
    "ship": ["test", "docs"], "test": ["build"], "build": [], "docs": ["build"],
}
print(task_order(steps))
print(task_order({"a": ["b"], "b": ["a"], "c": []}))
```

Output:
```text
['build', 'test', 'docs', 'ship']
None
```

Tasks in a cycle wait for each other, so their number never reaches zero, and they are missing at the end. So the same code finds cycles. The cost is O(V + E). Be careful with the direction of the edges. Problems often say "to take a you must first take b", which is an edge from b to a.

There can be many valid orders. If you want a fixed one, for example the smallest by name, replace the queue by a heap.

### The same with DFS

A task is written down after all tasks that depend on it were visited. The reversed list is a topological order. If you walk along the "needs" edges instead, no reversal is necessary, because everything that a task needs finishes first.

```python
def task_order(needs):
    state, order = {}, []

    def visit(task):
        if state.get(task) == "open":
            raise ValueError("cycle at " + task)
        if task in state:
            return
        state[task] = "open"
        for needed in needs[task]:
            visit(needed)
        state[task] = "done"
        order.append(task)

    for task in needs:
        visit(task)
    return order


print(task_order({"ship": ["test"], "test": ["build"], "build": []}))
```

Output:
```text
['build', 'test', 'ship']
```

Python also has `graphlib.TopologicalSorter` in the standard library. It takes the same kind of dictionary and raises an error for a cycle.

### How long does the project take?

Each task has a duration, and independent tasks can run at the same time. The earliest finish of a task is its duration plus the latest finish of the tasks that it needs. That is dynamic programming on a DAG: a topological order is exactly the order in which the states can be computed.

```python
from graphlib import TopologicalSorter


def project_time(needs, duration):
    finish, reason = {}, {}
    for task in TopologicalSorter(needs).static_order():
        reason[task] = max(needs[task], key=finish.get, default=None)
        finish[task] = duration[task] + finish.get(reason[task], 0)
    task = max(finish, key=finish.get)
    path = []
    while task:
        path.append(task)
        task = reason[task]
    return max(finish.values()), path[::-1]


needs = {"plan": [], "build": ["plan"], "text": ["plan"], "ship": ["build", "text"]}
print(project_time(needs, {"plan": 2, "build": 5, "text": 3, "ship": 1}))
```

Output:
```text
(8, ['plan', 'build', 'ship'])
```

The chain that decides the total time is the **critical path**. Delaying any task on it delays the project. This is a longest path problem. In a general graph the longest path is very hard to find, but in a DAG it takes O(V + E). The same order also gives shortest paths and the number of paths in a DAG, also with negative edges.

### An order hidden in words

You get words that are sorted by an unknown alphabet, for example "wrt", "wrf", "er", "ett", "rftt". Find an order of the letters. Compare neighbors in the list. The first position where two words differ gives one rule: the letter of the earlier word comes first. Every rule is an edge, and a topological order of the letters is the answer.

```python
from graphlib import TopologicalSorter


def alphabet(words):
    before = {letter: set() for word in words for letter in word}
    for a, b in zip(words, words[1:]):
        for x, y in zip(a, b):
            if x != y:
                before[y].add(x)
                break
        else:
            if len(a) > len(b):
                return None
    return "".join(TopologicalSorter(before).static_order())


print(alphabet(["wrt", "wrf", "er", "ett", "rftt"]), alphabet(["abc", "ab"]))
```

Output:
```text
wertf None
```

Only the first difference tells you anything. The letters after it are not compared. The `else` part of the loop runs when no difference was found. Then the shorter word must come first, and a longer word before its own beginning is an invalid list.

### Recognize it

Words such as "before", "depends on", "prerequisite", "needs" or "in which order" point to this pattern. If the task asks for the fewest rounds when everything ready runs at the same time, count the levels of Kahn's algorithm, as with levels in BFS.

### Exercise

Courses are numbered from 0 to n - 1, and a pair (a, b) means that a needs b. You can take any number of courses per term. Write `terms(n, pairs)`, the fewest terms, or None if it is impossible. `terms(4, [(1, 0), (2, 0), (3, 1)])` returns 3.

### Solution

```python
def terms(n, pairs):
    after = [[] for _ in range(n)]
    open_count = [0] * n
    for course, needed in pairs:
        after[needed].append(course)
        open_count[course] += 1
    ready = [c for c in range(n) if open_count[c] == 0]
    count = done = 0
    while ready:
        count += 1
        done += len(ready)
        following = []
        for course in ready:
            for other in after[course]:
                open_count[other] -= 1
                if open_count[other] == 0:
                    following.append(other)
        ready = following
    return count if done == n else None


print(terms(4, [(1, 0), (2, 0), (3, 1)]), terms(2, [(0, 1), (1, 0)]))
```

Output:
```text
3 None
```

Each round takes everything that is ready, so the number of rounds is the length of the longest chain of needs. No plan can be shorter than that chain.

### Key points

- A topological order exists exactly when the directed graph has no cycle.
- Kahn: start with in-degree zero, and reduce the count of the tasks that wait. Missing tasks at the end mean a cycle.
- With DFS, write a node down after everything that it depends on.
- A topological order is the right order for DP on a DAG, such as the longest path.
- Check the direction of the edges before you write code.

### Questions

Question: How does Kahn's algorithm discover that two tasks depend on each other in a circle?
Answer: Tasks in a cycle always wait for each other, so their count of open needs never reaches zero and they are never taken. If fewer tasks are finished than exist, the rest contains a cycle.

Question: Is the topological order of a graph unique?
Answer: Usually not. Whenever two tasks are ready at the same time, either can go first. It is unique exactly when the ready list never holds more than one task, which means that each task has an edge to the next one in the order.

Question: Why can you find the longest path in a DAG quickly, but not in a general graph?
Answer: In a DAG a topological order lets you compute the best value of each node once, after all nodes before it. With cycles there is no such order, and a longest path without repeated nodes depends on which nodes were used, so the state would need the whole set.

Question: You have many packages with dependencies and four machines. What does the topological order give you, and what does it not?
Answer: It tells you which packages are ready at each moment, so you can hand them to free machines. It does not give the best schedule for a limited number of machines, which is a hard problem in general. A common rule is to start the packages on the longest remaining chain first.

## Search over states
In many puzzles there is no graph in the text. You turn a lock, change one letter of a word, or pour water between jugs. Yet these are graph problems. Each possible **state** of the system is a node, and each allowed move is an edge. "The fewest moves" is then a BFS. You never build this graph. You only write a function that gives the next states.

### Three questions

1. What describes the situation completely? That is the state. It must be hashable: a text, a number or a tuple.
2. Which moves lead from one state to the next?
3. How many states are there? The product of all possibilities tells you whether the search can work.

Here is a frame that solves all such problems.

```python
from collections import deque


def fewest_moves(start, is_goal, next_states):
    seen = {start}
    queue = deque([(start, 0)])
    while queue:
        state, moves = queue.popleft()
        if is_goal(state):
            return moves
        for other in next_states(state):
            if other not in seen:
                seen.add(other)
                queue.append((other, moves + 1))
    return None


def pour(state, sizes=(5, 3)):
    a, b = state
    to_b, to_a = min(a, sizes[1] - b), min(b, sizes[0] - a)
    return [
        (sizes[0], b), (a, sizes[1]), (0, b), (a, 0),
        (a - to_b, b + to_b), (a + to_a, b - to_a),
    ]


print(fewest_moves((0, 0), lambda s: 4 in s, pour))
```

Output:
```text
6
```

The jugs hold 5 and 3 liters, and you want exactly 4. The state is the pair of amounts. The moves are: fill a jug, empty a jug, or pour until one is empty or the other is full. There are at most 6 * 4 states, so the search is tiny.

### Change one letter at a time

Go from one word to another by changing one letter at a time. Every word in between must be in a list. How many steps are needed? The neighbors of a word can be found in two ways. Compare it with every word in the list, which costs O(list size * length) per word. Or try all 26 letters at each position, which costs O(26 * length²) and does not depend on the list size.

```python
from collections import deque
from string import ascii_lowercase


def ladder(first, last, words):
    left = set(words)
    queue = deque([(first, [first])])
    while queue:
        word, path = queue.popleft()
        if word == last:
            return path
        for i in range(len(word)):
            for letter in ascii_lowercase:
                other = word[:i] + letter + word[i + 1 :]
                if other in left:
                    left.remove(other)
                    queue.append((other, [*path, other]))
    return None


print(ladder("cold", "warm", ["cord", "card", "ward", "warm", "word", "core"]))
```

Output:
```text
['cold', 'cord', 'word', 'ward', 'warm']
```

Copying the path into each queue entry is short to write but costs memory. For long paths use parents, as in the maze.

### When the position is not enough

A maze has doors and keys. To pass a door you need its key. Now the cell alone is not a complete state, because the same cell with a key and without it has different futures. The state is (cell, set of keys). Visiting a cell again with more keys is allowed and necessary.

A set of up to about 20 things fits into one whole number, where bit i says whether you have thing i. The chapter on bits explains this in detail. `keys | (1 << i)` adds thing i, and `keys >> i & 1` tests it.

```python
from collections import deque


def collect_keys(maze):
    cells = {(r, c): v for r, row in enumerate(maze) for c, v in enumerate(row)}
    start = next(cell for cell, v in cells.items() if v == "@")
    every_key = (1 << sum(v.islower() for v in cells.values())) - 1
    seen, queue = {(start, 0)}, deque([(start, 0, 0)])
    while queue:
        (r, c), keys, steps = queue.popleft()
        if keys == every_key:
            return steps
        for cell in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
            value = cells.get(cell, "#")
            if value == "#":
                continue
            if value.isupper() and not keys >> (ord(value) - ord("A")) & 1:
                continue
            held = keys
            if value.islower():
                held |= 1 << (ord(value) - ord("a"))
            if (cell, held) not in seen:
                seen.add((cell, held))
                queue.append((cell, held, steps + 1))
    return None


print(collect_keys(["@.a.#", "###.#", "b.A.B"]))
```

Output:
```text
8
```

The number of states is cells * 2^keys, and the cost is proportional to it. "The shortest path when you may break k walls" is the same idea with the state (cell, walls broken).

### Search from both sides

Suppose that each state has b next states and the goal is d steps away. A BFS visits about b^d states. Run one search from the start and one from the goal, and stop when they meet. Each goes only d/2 deep, so together they visit about 2 * b^(d/2) states. With b = 10 and d = 6, that is 2,000 instead of 1,000,000. This **bidirectional search** needs a known goal, and moves that can be reversed. Always extend the smaller of the two borders by one complete level.

### The usual mistakes

- A state that misses something, so that the search finds an impossible path or none at all.
- A state with too much in it, such as the path so far. Then no state ever repeats, and the search never ends in practice.
- Lists or dictionaries as states. Turn them into tuples.
- No estimate of the number of states before you start.

### Exercise

A lock has four wheels with the digits 0 to 9. One move turns one wheel by one step in either direction, and 9 is next to 0. Some positions are blocked. Write `turns(target, blocked)`, the fewest moves from "0000". `turns("0009", [])` returns 1.

### Solution

```python
from collections import deque


def turns(target, blocked):
    seen = set(blocked)
    if "0000" in seen:
        return None
    seen.add("0000")
    queue = deque([("0000", 0)])
    while queue:
        code, moves = queue.popleft()
        if code == target:
            return moves
        for i, digit in enumerate(code):
            for step in (1, 9):
                turned = str((int(digit) + step) % 10)
                other = code[:i] + turned + code[i + 1 :]
                if other not in seen:
                    seen.add(other)
                    queue.append((other, moves + 1))
    return None


print(turns("0009", []), turns("0202", ["0201", "0101", "0102", "1212", "2002"]))
```

Output:
```text
1 6
```

There are 10,000 states with 8 moves each, so the search is small. Blocked positions are treated as already visited. A step of 9 modulo 10 is one step back.

### Key points

- "Fewest moves" in a puzzle is BFS over states, even when no graph is mentioned.
- The state holds everything that affects the future, and nothing else.
- Estimate the number of states first.
- Add keys, broken walls or remaining moves to the state when the position alone is not enough.
- Searching from both sides cuts b^d to about 2 * b^(d/2).

### Questions

Question: How do you decide what belongs to the state in a search problem?
Answer: The state must hold everything that decides which moves are possible later and whether the goal is reached. Two situations with the same future must be the same state. The path so far does not belong to it, because it would make every state unique.

Question: In a maze with keys, why can you not use a simple visited set of cells?
Answer: Coming back to a cell with a new key opens doors that were closed before. So the same cell with different keys is a different state. The visited set must hold pairs of cell and keys.

Question: What does bidirectional search need, and what does it save?
Answer: It needs a known goal state and a way to walk moves backwards. Two searches of half the depth meet in the middle. With b choices per step and depth d, the work falls from about b^d to about 2 * b^(d/2).

Question: The interviewer asks for the fewest changes from one word to another in a list of 100,000 words of length 5. How do you find the neighbors of a word?
Answer: Replace each of the 5 positions by each of the 26 letters and look the result up in a set. That is 130 lookups per word. Comparing with all 100,000 words would cost far more per word.
