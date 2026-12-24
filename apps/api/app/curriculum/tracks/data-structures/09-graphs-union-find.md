---
title: Graphs and union find
level: intermediate
---

## Ways to store a graph
A tree allows one parent per node and no cycles. Roads, friendships, web links and the dependencies between programs do not follow this rule. A **graph** is the general form: a set of **nodes** (also called vertices) and a set of **edges** that connect pairs of them.

| Word | Meaning |
|---|---|
| directed | an edge goes one way, such as "follows" |
| undirected | an edge goes both ways, such as "is a friend of" |
| weighted | each edge has a number, such as a distance |
| degree | the number of edges at a node |
| path, cycle | a way along edges, a way that comes back to its start |
| connected | there is a path between every two nodes |
| DAG | a directed graph without cycles |

We write V for the number of nodes and E for the number of edges. A simple undirected graph has at most V(V - 1) / 2 edges. Graphs with far fewer are called **sparse**, and nearly all large graphs in practice are.

### Three representations

The same graph in three forms:

```text
A --- B        edge list          (A,B) (A,C) (B,C) (C,D)
 \   /
  \ /          adjacency list     A: B C
   C                              B: A C
   |                              C: A B D
   D                              D: C

               adjacency matrix       A B C D
                                    A 0 1 1 0
                                    B 1 0 1 0
                                    C 1 1 0 1
                                    D 0 0 1 0
```

- An **edge list** is what you usually get as input. It is compact, but to find the neighbors of a node you must read all of it.
- An **adjacency list** stores for each node its neighbors. It is the normal choice.
- An **adjacency matrix** has a cell for every pair of nodes. It answers "is there an edge?" at once, but it needs V² cells, even if most are 0.

| Operation | Edge list | Adjacency list | Matrix |
|---|---|---|---|
| memory | O(E) | O(V + E) | O(V²) |
| is there an edge a to b? | O(E) | O(degree of a) | O(1) |
| all neighbors of a | O(E) | O(degree of a) | O(V) |
| add an edge | O(1) | O(1) | O(1) |

Take a network of 100,000 users who follow 200 others each. The list stores 20 million entries. The matrix needs ten billion cells. On the other hand, for 200 cities with direct flights between most of them, the matrix is small and simple.

If you store the neighbors in a **set** or a dictionary, the question "is there an edge?" also takes O(1) on average.

### Building an adjacency list

```python
from collections import defaultdict


def build(edges, directed=False):
    graph = defaultdict(list)
    for a, b in edges:
        graph[a].append(b)
        if directed:
            graph[b]
        else:
            graph[b].append(a)
    return dict(graph)


edges = [("A", "B"), ("A", "C"), ("B", "C"), ("C", "D")]
print(build(edges))
print(build(edges, directed=True))
```

Output:
```text
{'A': ['B', 'C'], 'B': ['A', 'C'], 'C': ['A', 'B', 'D'], 'D': ['C']}
{'A': ['B', 'C'], 'B': ['C'], 'C': ['D'], 'D': []}
```

Two mistakes are frequent here. The first is to forget the second direction in an undirected graph. The second is to lose nodes: D has no outgoing edge, so without the line `graph[b]`, the directed graph would not contain D at all. (Reading a missing key of a `defaultdict` creates it.) Nodes without any edge do not appear in an edge list, so you must add them from another source.

For weights, store pairs: `graph[a].append((b, 7))`, or a dictionary of dictionaries: `graph[a][b] = 7`.

When the nodes are numbered from 0 to n - 1, a list of lists is faster than a dictionary: `graph = [[] for _ in range(n)]`. If the names are texts, map each name to a number first. Never write `[[]] * n`, as you saw with matrices.

### Graphs without a stored structure

Often you do not need to build anything. In a maze on a grid, the neighbors of a cell can be calculated. In a word game, the neighbors of a word are all words that differ in one letter. In a puzzle, the nodes are the positions, and the edges are the moves. This is an **implicit graph**. You write a function `neighbors(node)`, and every graph algorithm works with it. Seeing the graph behind a problem that never says "graph" is half of the solution.

### Compressed form for large graphs

For a large graph that does not change, put all neighbor lists one after another into a single array, and keep a second array with the start of each list. The neighbors of node i are `targets[start[i]:start[i + 1]]`. This is the same compressed sparse row form that you met with matrices. It uses little memory and is fast to read.

### Exercise

You get directed links between pages as pairs. Print for each page how many links point **to** it, called the **in-degree**, sorted by page. Use the links `[("home", "shop"), ("home", "help"), ("shop", "help")]`. Pages without incoming links must appear with 0.

### Solution

```python
links = [("home", "shop"), ("home", "help"), ("shop", "help")]

incoming = {}
for source, target in links:
    incoming.setdefault(source, 0)
    incoming[target] = incoming.get(target, 0) + 1
print(sorted(incoming.items()))
```

Output:
```text
[('help', 2), ('home', 0), ('shop', 1)]
```

The `setdefault` line makes sure that a page that only links to others is not lost. In-degrees are the base of an algorithm in the next lesson.

### Key points

- An adjacency list needs O(V + E) memory and is the normal choice, because most graphs are sparse.
- A matrix needs O(V²) memory and tells in O(1) whether an edge exists.
- In an undirected graph, store each edge in both directions, and do not lose nodes without edges.
- Many problems hide a graph whose neighbors you can calculate.

### Questions

Question: When would you store a graph as a matrix?
Answer: When it is small or dense, so that most cells are used, or when the program asks very often whether an edge exists. Some algorithms, such as the all-pairs shortest path method with three loops, also work directly on a matrix. For large sparse graphs the V² cells are a waste.

Question: What is the cost of visiting all edges with an adjacency list and with a matrix?
Answer: O(V + E) with the list, because each node and each stored edge is read once. With a matrix it is O(V²), because all cells must be read, also the empty ones.

Question: You read a directed graph from an edge list, and later a lookup of a node fails with a missing key. What happened?
Answer: The node has no outgoing edges, or no edges at all. If you only create entries for the first node of each pair, such nodes never get a list. Create an entry for both ends, and add isolated nodes from the full list of nodes.

## Walking through graphs
To answer questions about a graph, you walk through it. The two walks from trees work here too, with one addition: a graph can have cycles, so you must remember which nodes you have **visited**. Without that, the walk never ends.

### Breadth-first search: nearest first

**Breadth-first search** (BFS) uses a queue. It visits first the start, then everything one edge away, then two edges, and so on. So the first time it reaches a node, it has used the smallest number of edges.

```python
from collections import deque


def shortest_path(graph, start, goal):
    came_from = {start: None}
    waiting = deque([start])
    while waiting:
        node = waiting.popleft()
        if node == goal:
            path = []
            while node is not None:
                path.append(node)
                node = came_from[node]
            return path[::-1]
        for neighbor in graph[node]:
            if neighbor not in came_from:
                came_from[neighbor] = node
                waiting.append(neighbor)
    return None


graph = {"A": ["B", "C"], "B": ["A", "D"], "C": ["A", "D"],
         "D": ["B", "C", "E"], "E": ["D"], "F": []}
print(shortest_path(graph, "A", "E"), shortest_path(graph, "A", "F"))
```

Output:
```text
['A', 'B', 'D', 'E'] None
```

`came_from` does two jobs. It marks visited nodes, and it stores the way back. Mark a node when you **add** it to the queue, not when you take it out. Otherwise D would be added twice, by B and by C, and in a dense graph the queue explodes.

### Depth-first search: go deep, then back

**Depth-first search** (DFS) follows one path as far as possible and then steps back. It uses recursion or a stack. It does not find shortest paths, but it is short, and it fits questions such as "what can I reach?".

Problem: count the islands on a map, where 1 is land. Each land cell is a node, and its neighbors are the land cells beside it. Start a walk at each cell that was not visited. The number of walks is the number of islands. Such a group is called a **connected component**.

```python
def count_islands(grid):
    rows, cols = len(grid), len(grid[0])
    seen = set()

    def explore(start):
        waiting = [start]
        seen.add(start)
        while waiting:
            r, c = waiting.pop()
            for cell in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
                inside = 0 <= cell[0] < rows and 0 <= cell[1] < cols
                if inside and cell not in seen and grid[cell[0]][cell[1]]:
                    seen.add(cell)
                    waiting.append(cell)

    islands = 0
    for r in range(rows):
        for c in range(cols):
            if grid[r][c] and (r, c) not in seen:
                islands += 1
                explore((r, c))
    return islands


print(count_islands([[1, 1, 0, 0], [0, 1, 0, 1], [0, 0, 0, 1], [1, 0, 0, 0]]))
```

Output:
```text
3
```

Both searches visit each node once and look at each edge once or twice, so they cost O(V + E) time and O(V) space.

### Order with dependencies

Problem: courses have prerequisites. Find an order in which you can take them, or say that there is none. This is a **topological order** of a directed graph, and it exists only if there is no cycle.

Count for each node how many incoming edges it has. A node with 0 can come first. Take it, and lower the count of its followers. Whoever reaches 0 is next.

```python
from collections import deque


def course_order(courses, needs):
    followers = {course: [] for course in courses}
    open_needs = {course: 0 for course in courses}
    for course, needed in needs:
        followers[needed].append(course)
        open_needs[course] += 1
    ready = deque(c for c in courses if open_needs[c] == 0)
    order = []
    while ready:
        course = ready.popleft()
        order.append(course)
        for follower in followers[course]:
            open_needs[follower] -= 1
            if open_needs[follower] == 0:
                ready.append(follower)
    return order if len(order) == len(courses) else None


print(course_order(["ai", "math", "code"], [("ai", "math"), ("ai", "code")]))
print(course_order(["a", "b"], [("a", "b"), ("b", "a")]))
```

Output:
```text
['math', 'code', 'ai']
None
```

In a cycle, every node waits for another, so none of them ever reaches 0, and the order stays too short. That is the test for a cycle. Build tools and package managers work this way.

### When edges have different lengths

BFS counts edges. If the edges have weights, the way with the fewest edges may be the longest. **Dijkstra's algorithm** replaces the queue by a priority queue: always continue from the node with the smallest known distance. When a node is taken from the heap for the first time, its distance is final. This needs weights that are not negative.

```python
import heapq


def distances(roads, start):
    final = {}
    heap = [(0, start)]
    while heap:
        far, place = heapq.heappop(heap)
        if place in final:
            continue
        final[place] = far
        for neighbor, length in roads[place]:
            if neighbor not in final:
                heapq.heappush(heap, (far + length, neighbor))
    return final


roads = {"A": [("B", 7), ("C", 2)], "B": [("D", 1)],
         "C": [("B", 3), ("D", 8)], "D": []}
print(distances(roads, "A"))
```

Output:
```text
{'A': 0, 'C': 2, 'B': 5, 'D': 6}
```

The direct road to B costs 7, but over C it costs 5. The old entry with 7 stays in the heap and is skipped later. This is the lazy deletion from the lesson on priority queues. The cost is O(E log V) for a simple graph.

### Exercise

Oranges lie on a grid: 0 is empty, 1 is fresh, 2 is rotten. Each minute, a rotten orange infects its fresh neighbors. Return the minutes until all are rotten, or -1. For `[[2, 1, 1], [1, 1, 0], [0, 1, 1]]` the answer is 4.

### Solution

```python
from collections import deque


def minutes_to_rot(grid):
    fresh = {(r, c) for r, row in enumerate(grid)
             for c, cell in enumerate(row) if cell == 1}
    waiting = deque((r, c, 0) for r, row in enumerate(grid)
                    for c, cell in enumerate(row) if cell == 2)
    minute = 0
    while waiting:
        r, c, minute = waiting.popleft()
        for cell in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
            if cell in fresh:
                fresh.remove(cell)
                waiting.append((*cell, minute + 1))
    return -1 if fresh else minute


print(minutes_to_rot([[2, 1, 1], [1, 1, 0], [0, 1, 1]]))
print(minutes_to_rot([[2, 0, 1]]))
```

Output:
```text
4
-1
```

All rotten oranges start in the queue together. This is a breadth-first search with several starts, and the last minute taken from the queue is the largest distance. The set of fresh cells also does the work of a visited set and of the border check.

### Key points

- Mark nodes as visited when you add them, because graphs can have cycles.
- BFS uses a queue and finds paths with the fewest edges, and DFS uses a stack or recursion.
- A topological order takes nodes without open needs again and again, and it fails exactly when there is a cycle.
- With weights that are not negative, use Dijkstra's algorithm with a heap.

### Questions

Question: Why does breadth-first search find the shortest path in a graph without weights?
Answer: The queue hands out nodes in the order of their distance from the start. All nodes at distance d are handled before any node at distance d + 1. So the first time a node is reached, no shorter way can exist.

Question: What happens if you mark a node as visited only when you take it out of the queue?
Answer: The same node can be added several times, once by each neighbor that sees it before it is taken out. The result is still right if you skip nodes that were already handled, but the queue gets much larger. Marking at the time of adding avoids that.

Question: How can you tell whether tasks with dependencies contain a cycle?
Answer: Try to build a topological order by taking tasks without open needs. If some tasks are left over at the end, they wait for each other, so there is a cycle. A depth-first search that meets a node on its current path also proves a cycle.

Question: Why does Dijkstra's algorithm fail with negative weights?
Answer: It treats the distance as final when a node leaves the heap, because every longer way can only add to it. With a negative edge, a way that looks longer now could become shorter later. The Bellman-Ford algorithm handles negative weights, at a higher cost.

## Union find for connected groups
Computers in a network are connected by cables one after another. After each cable somebody asks: can computer 3 reach computer 8 now? A graph search answers in O(V + E) for each question. When cables are only **added**, there is something much faster.

**Union find**, also called a **disjoint set**, keeps items in groups. It knows two operations.

- `find(x)` returns the representative of the group of x. Two items are in the same group when their representatives are equal.
- `union(a, b)` joins the two groups.

### Groups as trees

Each item points to a parent. The item at the top points to itself, and it is the representative, called the **root**. All of this fits into one array.

```text
start            0   1   2   3   4          parent = [0 1 2 3 4]

union(0, 1)      0       2   3   4          parent = [0 0 2 3 4]
                 |
                 1

union(2, 3)      0       2       4          parent = [0 0 2 2 4]
                 |       |
                 1       3

union(1, 3)      0               4          parent = [0 0 0 2 4]
                / \
               1   2
                   |
                   3
```

`union(1, 3)` first finds the roots, 0 and 2, and then connects the **roots**. Connecting 1 and 3 directly would tear 3 away from its group.

### Two improvements

The simple form can build a long line, and then `find` is O(n). Two small changes prevent it.

1. **Union by size**: hang the smaller tree under the root of the larger one. Then the height is at most log n, because an item gets one level deeper only when its group at least doubles.
2. **Path compression**: when `find` walks up, it lets the nodes on the way point nearer to the root. The next search is shorter.

With both, a series of m operations costs O(m × a(n)). The function a(n), the inverse Ackermann function, is at most 4 for every number that can appear in practice. So the amortized cost is constant for all practical purposes.

```python
class UnionFind:
    def __init__(self, count):
        self.parent = list(range(count))
        self.size = [1] * count
        self.groups = count

    def find(self, item):
        while self.parent[item] != item:
            self.parent[item] = self.parent[self.parent[item]]
            item = self.parent[item]
        return item

    def union(self, a, b):
        a, b = self.find(a), self.find(b)
        if a == b:
            return False
        if self.size[a] < self.size[b]:
            a, b = b, a
        self.parent[b] = a
        self.size[a] += self.size[b]
        self.groups -= 1
        return True


network = UnionFind(6)
for a, b in ((0, 1), (2, 3), (1, 3), (0, 2)):
    print(a, b, network.union(a, b))
print(network.find(0) == network.find(3), network.find(0) == network.find(5))
print(network.groups, network.size[network.find(1)])
```

Output:
```text
0 1 True
2 3 True
1 3 True
0 2 False
True False
3 4
```

The line in the loop of `find` lets each node point to its grandparent. This is called **path halving**, a form of path compression that needs one pass and no recursion.

The last union returns False, because 0 and 2 were already connected. This return value is very useful: in an undirected graph, an edge between two nodes of the same group **closes a cycle**.

The size is right only for roots. `network.size[1]` would be an old value, so always ask for `size[find(x)]`.

### Minimum spanning tree

Problem: connect all houses with cables at the lowest total cost. The result is a tree that reaches every node, called a **minimum spanning tree**. **Kruskal's algorithm** sorts the edges by cost and takes each edge that does not close a cycle.

```python
def cheapest_network(count, cables):
    parent = list(range(count))

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    total, used = 0, []
    for cost, a, b in sorted(cables):
        root_a, root_b = find(a), find(b)
        if root_a != root_b:
            parent[root_a] = root_b
            total += cost
            used.append((a, b))
    return total, used


cables = [(4, 0, 1), (1, 1, 2), (3, 0, 2), (7, 2, 3), (5, 1, 3)]
print(cheapest_network(4, cables))
```

Output:
```text
(9, [(1, 2), (0, 2), (1, 3)])
```

The cable (0, 1) with the cost 4 is skipped, since 0 and 1 are already connected over 2. Sorting takes O(E log E), and it dominates the cost.

### Names instead of numbers

Real items are often texts. Problem: accounts list e-mail addresses, and two accounts with a shared address belong to the same person. Give each account a number. Keep a map from each address to the first account that had it. When an address appears again, join the two accounts. At the end, collect the addresses by the root of their account.

### What it cannot do

- It cannot **split** groups again. If cables are also removed, you need other methods. When all changes are known in advance, a trick helps: go through them backwards, so that each removal becomes an addition.
- It does not know the path between two items, only that there is one.
- It handles undirected connections only.

| Need | Use |
|---|---|
| is a connected to b, once | BFS or DFS |
| the same, many times, while edges are added | union find |
| the path itself, or the distance | BFS, or Dijkstra with weights |

### Exercise

An undirected graph was a tree with n nodes, numbered from 1, until somebody added one extra edge. Find an edge that can be removed so that it is a tree again. If there are several, return the one that comes last in the list. For `[(1, 2), (1, 3), (2, 3)]` the answer is `(2, 3)`.

### Solution

```python
def extra_edge(edges):
    parent = list(range(len(edges) + 1))

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    for a, b in edges:
        root_a, root_b = find(a), find(b)
        if root_a == root_b:
            return a, b
        parent[root_a] = root_b
    return None


print(extra_edge([(1, 2), (1, 3), (2, 3)]))
print(extra_edge([(1, 2), (2, 3), (3, 4), (1, 4), (1, 5)]))
```

Output:
```text
(2, 3)
(1, 4)
```

A tree with n nodes has n - 1 edges, so with the extra one there are n edges, and `len(edges) + 1` places are enough for the numbers 1 to n. The first edge that closes the cycle is also the last edge of the cycle in the list, so it is the right answer.

### Key points

- Union find keeps groups as trees, and the root is the name of the group.
- Always connect the roots, never the items themselves.
- Union by size and path compression together make the operations practically constant, amortized.
- A union of two items in the same group means that the edge closes a cycle. Groups cannot be split.

### Questions

Question: What do union by size and path compression do?
Answer: Union by size hangs the smaller tree under the larger, so the height stays at most logarithmic. Path compression makes the nodes on a search path point closer to the root, so later searches are shorter. With both, the amortized cost is almost constant.

Question: How do you detect a cycle in an undirected graph with union find?
Answer: Go through the edges. If both ends of an edge already have the same root, there is a path between them, and the new edge closes a cycle. Otherwise join the two groups. This does not work for directed graphs, where the direction of the path matters.

Question: Why must union connect the roots and not the two given items?
Answer: An item that is not a root already has a parent. Giving it a new one would cut it, and everything below it, off from its old group. Connecting the roots joins both trees completely.

Question: Connections in your network can also be removed. Is union find still the right structure?
Answer: Not directly, because it cannot split a group. For rare questions I would run a graph search on the current edges. If all changes are known in advance, I can process them backwards so that removals become additions.
