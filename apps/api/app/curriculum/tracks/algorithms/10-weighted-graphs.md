---
title: Weighted graphs and connectivity
level: advanced
---

## Dijkstra and 0-1 breadth first search
When edges have lengths, counting edges is not enough. A route with three short roads can be shorter than one long road. **Dijkstra's algorithm** finds the shortest distance from one start to all other nodes when no edge is negative.

### The idea

Keep a tentative distance for each node. Always take the unfinished node with the smallest tentative distance. This distance is now final. Then look at each edge that leaves the node, and check whether the way through the node is shorter for the neighbor. Improving a neighbor in this way is called **relaxing** the edge. A min-heap gives you the nearest node quickly.

```python
import heapq


def shortest(graph, start):
    distance, heap = {start: 0}, [(0, start)]
    while heap:
        far, node = heapq.heappop(heap)
        if far > distance[node]:
            print("skip old", (far, node))
            continue
        print("final", node, far)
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
final A 0
final C 2
final B 5
final D 6
skip old (7, 'B')
skip old (10, 'D')
{'A': 0, 'B': 5, 'C': 2, 'D': 6}
```

Python's heap cannot change an entry. So the code pushes a second entry when a node improves, and the older, longer entry stays in the heap. When it comes out, its distance is larger than the known one, and it is skipped. Without this check the result is still right, but nodes are processed several times.

With E edges there are at most E pushes, so the time is O((V + E) log V). For a very dense graph, a version without a heap that searches the nearest node in a loop takes O(V²), which can be better.

### Why it is correct, and when it is not

Suppose that node u has the smallest tentative distance d. Any other way to u must leave the finished nodes through some other node, whose distance is at least d. From there, more edges follow, and they add zero or more. So no other way can be shorter than d.

The argument needs edges that are not negative. With a negative edge, a longer way could become shorter later, after u was declared final. Adding a constant to all edges does not repair this, because paths with more edges would grow by more.

### Variants that interviews like

**Return the path.** Store `parent[other] = node` whenever you improve a distance, as in BFS.

**A different kind of distance.** You climb over a grid of heights and want the path whose largest step between two cells is as small as possible. Replace the sum by a maximum: `new = max(far, step)`. The algorithm still works, because the value of a path never gets smaller when the path gets longer. Best product of probabilities works the same way with a max-heap, because a factor of at most 1 never raises the product.

```python
import heapq


def easiest_climb(heights):
    rows, columns = len(heights), len(heights[0])
    effort, heap = {(0, 0): 0}, [(0, 0, 0)]
    while heap:
        worst, r, c = heapq.heappop(heap)
        if (r, c) == (rows - 1, columns - 1):
            return worst
        if worst > effort[r, c]:
            continue
        for a, b in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
            if 0 <= a < rows and 0 <= b < columns:
                new = max(worst, abs(heights[a][b] - heights[r][c]))
                if new < effort.get((a, b), float("inf")):
                    effort[a, b] = new
                    heapq.heappush(heap, (new, a, b))


print(easiest_climb([[1, 2, 2], [3, 8, 2], [5, 3, 5]]))
```

Output:
```text
2
```

You may stop as soon as the goal is taken **from** the heap. Stopping when it is first put in is a mistake, because a better way may still come.

**More state.** If you may use one free ticket, the node is (city, ticket used or not). As in the lesson on states, run the same algorithm on the larger graph.

**A* search** adds an estimate of the remaining distance to the order of the heap, for example the straight line on a map. It usually explores fewer nodes, and the result stays right as long as the estimate never exceeds the true remaining distance.

### Edges of length 0 or 1

If every edge costs 0 or 1, you do not need a heap. Use a **deque**. Put a neighbor at the front when the edge costs 0, and at the back when it costs 1. The deque then always stays sorted by distance, as the queue in BFS does. This is **0-1 BFS**, and it runs in O(V + E).

Example: each cell of a grid has an arrow. Following it is free, and going in another direction costs 1. What is the cheapest way to the opposite corner?

```python
from collections import deque


def fewest_changes(arrows):
    rows, columns = len(arrows), len(arrows[0])
    cost, queue = {(0, 0): 0}, deque([(0, 0)])
    moves = {">": (0, 1), "<": (0, -1), "v": (1, 0), "^": (-1, 0)}
    while queue:
        r, c = queue.popleft()
        for arrow, (dr, dc) in moves.items():
            cell = r + dr, c + dc
            if not (0 <= cell[0] < rows and 0 <= cell[1] < columns):
                continue
            price = 0 if arrows[r][c] == arrow else 1
            if cost[r, c] + price < cost.get(cell, float("inf")):
                cost[cell] = cost[r, c] + price
                (queue.append if price else queue.appendleft)(cell)
    return cost[rows - 1, columns - 1]


print(fewest_changes([">>v", "v<<", ">^<"]))
```

Output:
```text
1
```

Here a cell may enter the deque more than once, which is fine, because it enters again only with a smaller cost. Marking a cell as visited when it is added would be wrong now.

### Exercise

Signals travel over directed cables with a known time. Write `last_arrival(n, cables, start)`: the time until all n computers, numbered from 1, have received a signal from the start, or None. `last_arrival(4, [(2, 1, 1), (2, 3, 1), (3, 4, 1)], 2)` returns 2.

### Solution

```python
import heapq


def last_arrival(n, cables, start):
    graph = [[] for _ in range(n + 1)]
    for a, b, time in cables:
        graph[a].append((b, time))
    done, heap = {}, [(0, start)]
    while heap:
        now, node = heapq.heappop(heap)
        if node in done:
            continue
        done[node] = now
        for other, time in graph[node]:
            if other not in done:
                heapq.heappush(heap, (now + time, other))
    return max(done.values()) if len(done) == n else None


cables = [(2, 1, 1), (2, 3, 1), (3, 4, 1)]
print(last_arrival(4, cables, 2), last_arrival(4, cables, 1))
```

Output:
```text
2 None
```

The last arrival is the largest of the shortest distances. This version keeps only final nodes. It pushes a little more, but it is short and hard to get wrong.

### Key points

- Dijkstra takes the nearest unfinished node, and its distance is final if no edge is negative.
- Skip old heap entries instead of changing them. The cost is O((V + E) log V).
- Stop when the goal leaves the heap, not when it enters.
- The sum may be replaced by a maximum or a product, as long as a longer path never gets better.
- For lengths 0 and 1, a deque replaces the heap in O(V + E).

### Questions

Question: Why can Dijkstra's algorithm give a wrong answer when an edge has a negative length?
Answer: It treats a node as finished when it has the smallest tentative distance, because further edges can only add length. A negative edge could later open a shorter way to that node, which breaks this argument. Bellman-Ford handles negative edges.

Question: Can you add a constant to all edges to remove negative lengths and then use Dijkstra?
Answer: No. A path with k edges grows by k times the constant, so paths with more edges are punished more. The shortest path in the new graph can be a different one.

Question: Why do old entries remain in the heap, and is that a problem?
Answer: A binary heap gives no fast access to an entry in the middle, so the code pushes a new entry when a distance improves. Old entries are recognized because their distance is larger than the stored one, and they are skipped. The heap holds at most one entry per edge, so the growth stays the same.

Question: When is 0-1 BFS better than Dijkstra?
Answer: When all edges cost either 0 or 1, for example a free move and a paid move. A deque keeps the nodes in order without a heap, so the time is O(V + E) without the log factor.

## Bellman-Ford and all pairs of nodes
Dijkstra's algorithm fails with negative edges. They appear when an edge means a gain, a refund or a difference in time. This lesson covers two methods that allow them, and ends with a table for choosing.

### Relax every edge, again and again

**Bellman-Ford** does not choose a clever order. It relaxes all edges, and repeats that V - 1 times. After round i, every shortest path with at most i edges is found. A shortest path without a cycle has at most V - 1 edges, so V - 1 rounds are enough. The time is O(V * E).

If a further round still improves something, there is a **negative cycle** that can be reached from the start: you can go around it again and again and get shorter each time. Then no shortest path exists.

```python
def bellman_ford(nodes, edges, start):
    distance = dict.fromkeys(nodes, float("inf"))
    distance[start] = 0
    for round_number in range(len(nodes)):
        changed = False
        for a, b, length in edges:
            if distance[a] + length < distance[b]:
                distance[b] = distance[a] + length
                changed = True
        print("round", round_number + 1, distance)
        if not changed:
            return distance
    return None


edges = [("C", "D", 2), ("B", "C", -4), ("A", "B", 5), ("A", "C", 3)]
print(bellman_ford("ABCD", edges, "A") is not None)
print(bellman_ford("AB", [("A", "B", 1), ("B", "A", -2)], "A"))
```

Output:
```text
round 1 {'A': 0, 'B': 5, 'C': 3, 'D': inf}
round 2 {'A': 0, 'B': 5, 'C': 1, 'D': 5}
round 3 {'A': 0, 'B': 5, 'C': 1, 'D': 3}
round 4 {'A': 0, 'B': 5, 'C': 1, 'D': 3}
True
round 1 {'A': -1, 'B': 1}
round 2 {'A': -2, 'B': 0}
None
```

The order of the edges changes how many rounds are needed, but not the result. The flag `changed` stops early when nothing improves. In the second call, round 2 is round number V and still improves something, so there is a negative cycle.

### At most k edges

Find the cheapest flight with at most k flights. Plain Dijkstra does not count edges, so it may drop a route that is more expensive but has fewer flights. Bellman-Ford fits, because its rounds count edges. But one detail matters: within a round, use only the distances from the round **before**. Otherwise a route can grow by several edges in one round.

```python
def cheapest_flight(flights, start, goal, most_flights):
    price = {start: 0}
    for _ in range(most_flights):
        new = dict(price)
        for a, b, cost in flights:
            if a in price and price[a] + cost < new.get(b, float("inf")):
                new[b] = price[a] + cost
        price = new
    return price.get(goal)


flights = [("A", "B", 100), ("B", "C", 100), ("A", "C", 500), ("C", "D", 100)]
print([cheapest_flight(flights, "A", "D", k) for k in (1, 2, 3)])
```

Output:
```text
[None, 600, 300]
```

"At most k stops" means k + 1 flights. Read this carefully in the task.

### All pairs at once

**Floyd-Warshall** finds the shortest distances between all pairs of nodes. It is a DP with three loops. The state is: the shortest way from i to j that uses only the first k nodes as stops in between. When node k becomes allowed, the best way either ignores it or goes from i to k and then from k to j.

```python
def all_pairs(n, edges):
    inf = float("inf")
    d = [[0 if i == j else inf for j in range(n)] for i in range(n)]
    for a, b, length in edges:
        d[a][b] = min(d[a][b], length)
    for k in range(n):
        for i in range(n):
            for j in range(n):
                d[i][j] = min(d[i][j], d[i][k] + d[k][j])
    return d


for row in all_pairs(4, [(0, 1, 5), (1, 2, -2), (2, 3, 1), (0, 3, 9), (3, 1, 4)]):
    print(row)
```

Output:
```text
[0, 5, 3, 4]
[inf, 0, -2, -1]
[inf, 5, 0, 1]
[inf, 4, 2, 0]
```

The loop over k must be the outermost one. If it is inside, ways are combined before their parts are final, and some results are wrong. This is the mistake that interviewers look for. The time is O(V³) and the memory O(V²), so it suits up to about 400 nodes in compiled languages and fewer in plain Python. If an entry on the diagonal becomes negative, that node lies on a negative cycle.

The same loops with True and False answer "can i reach j" for all pairs.

### Products instead of sums

Money can be changed between currencies at given rates. Is there a circle of changes that ends with more than you started with? You look for a cycle with a product above 1. The logarithm turns products into sums, and with a minus sign the question becomes: is there a cycle with a negative sum of `-log(rate)`? That is the test for a negative cycle with Bellman-Ford. To find a cycle anywhere, begin with distance 0 for all nodes, not only for one start.

### Which algorithm

| Situation | Algorithm | Time |
|---|---|---|
| all edges count the same | BFS | O(V + E) |
| edges cost 0 or 1 | 0-1 BFS | O(V + E) |
| edges not negative, one start | Dijkstra with a heap | O((V + E) log V) |
| negative edges, one start | Bellman-Ford | O(V * E) |
| at most k edges | Bellman-Ford with k rounds | O(k * E) |
| directed, no cycles | DP in topological order | O(V + E) |
| all pairs, small graph | Floyd-Warshall | O(V³) |
| all pairs, few edges, not negative | Dijkstra from each node | O(V * (V + E) log V) |

An undirected edge with a negative length is already a negative cycle, because you can walk back and forth on it.

### Exercise

Conditions have the form x - y <= c, for example "task b starts at most 5 minutes after task a". Can all conditions be satisfied together? Hint: a shortest distance always satisfies `d[x] <= d[y] + length`, if there is an edge from y to x. Write `possible(names, conditions)` with conditions (x, y, c).

### Solution

```python
def possible(names, conditions):
    value = dict.fromkeys(names, 0)
    for _ in names:
        changed = False
        for x, y, c in conditions:
            if value[y] + c < value[x]:
                value[x] = value[y] + c
                changed = True
        if not changed:
            return value
    return None


print(possible("abc", [("b", "a", 5), ("a", "b", -2), ("c", "b", -1)]))
print(possible("ab", [("b", "a", 3), ("a", "b", -4)]))
```

Output:
```text
{'a': -2, 'b': 0, 'c': -1}
None
```

Each condition is an edge from y to x with length c. The distances are a solution, and they exist exactly when there is no negative cycle. In the second call, b - a must be at most 3 and at least 4, which is impossible. All values start at 0, as if an extra node had an edge of length 0 to every name. If the last of the rounds, one per name, still improves a value, there is a negative cycle.

### Key points

- Bellman-Ford relaxes all edges V - 1 times and allows negative edges. The time is O(V * E).
- An improvement in round V proves a negative cycle.
- For "at most k edges", use k rounds and only the values of the round before.
- Floyd-Warshall solves all pairs in O(V³), with k in the outer loop.
- Products become sums through logarithms.

### Questions

Question: Why are V - 1 rounds enough for Bellman-Ford?
Answer: Without negative cycles, a shortest path visits no node twice, so it has at most V - 1 edges. Each round extends the correct part of every shortest path by at least one edge. After V - 1 rounds all of them are complete.

Question: How do you find the cheapest route with at most two stops?
Answer: Two stops mean three edges, so run three rounds of Bellman-Ford and use in each round only the prices of the round before. Another way is Dijkstra on states of city and number of edges used. Plain Dijkstra is wrong, because it drops expensive routes with few edges.

Question: What happens if the k loop of Floyd-Warshall is the innermost loop?
Answer: The result can be wrong. The distance from i to j would be fixed after trying each stop once, at a time when the parts i to k and k to j are not final. With k outside, all pairs are correct for the first k stops before the next one is allowed.

Question: How would you detect a chance for profit in a table of exchange rates?
Answer: Use the currencies as nodes and minus the logarithm of the rate as the edge length. A circle with a product of rates above 1 becomes a negative cycle. Run Bellman-Ford with all distances at 0 and check whether round V still improves something.

## Minimum spanning trees and union-find
You want to connect several villages with cables. Each possible cable has a price. Every village must be connected to every other, directly or through others, at the lowest total price. The best solution never contains a cycle, because you could remove one cable of the cycle and stay connected. So it is a tree with V - 1 edges, a **minimum spanning tree**, MST.

This is not a shortest path problem. The way between two villages inside the MST can be longer than the shortest road between them. Only the total price is as small as possible.

### Why greedy works here

Both classic algorithms rest on the **cut property**. Divide the nodes into two groups in any way. The cheapest edge between the groups belongs to some MST. Proof by exchange: take an MST without this edge e. It must connect the groups with another edge f. Add e, which closes a cycle, and remove an edge f of this cycle that also crosses between the groups. The result is still a tree, and it is not more expensive, because e was the cheapest crossing edge.

### Union-find

Kruskal's algorithm needs to ask quickly: are these two nodes already connected? **Union-find**, also called a disjoint set, keeps groups. Each group is a small tree with a representative at its root. `find` walks up to the root. `union` hangs one root under another. Two improvements make it very fast: attach the smaller group to the larger one, and shorten the paths while you walk.

```python
class Groups:
    def __init__(self, items):
        self.parent = {item: item for item in items}
        self.size = dict.fromkeys(self.parent, 1)
        self.count = len(self.parent)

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
        self.count -= 1
        return True


def kruskal(nodes, edges):
    groups, total, chosen = Groups(nodes), 0, []
    for price, a, b in sorted(edges):
        if groups.union(a, b):
            total += price
            chosen.append(a + b)
    return (total, chosen) if groups.count == 1 else None


edges = [(4, "A", "B"), (1, "B", "C"), (3, "A", "C"), (7, "C", "D"), (5, "B", "D")]
print(kruskal("ABCD", edges))
```

Output:
```text
(9, ['BC', 'AC', 'BD'])
```

**Kruskal's algorithm** sorts the edges by price and takes each edge that joins two different groups. An edge inside a group would close a cycle, so it is skipped. When an edge is taken, it is the cheapest one that leaves the group of a, so the cut property applies. The time is O(E log E) for the sort. The union-find operations are almost constant: with both improvements, their amortized cost grows so slowly that it is below 5 for any size you will ever meet.

### Prim's algorithm

**Prim's algorithm** grows one tree. Start at any node. In each step, add the cheapest edge that leads from the tree to a new node. The code is nearly the same as Dijkstra's. The only difference is the key in the heap: the length of the single edge, not the distance from the start.

```python
import heapq


def prim(graph, start):
    inside, total = set(), 0
    heap = [(0, start)]
    while heap and len(inside) < len(graph):
        price, node = heapq.heappop(heap)
        if node in inside:
            continue
        inside.add(node)
        total += price
        for other, length in graph[node].items():
            if other not in inside:
                heapq.heappush(heap, (length, other))
    return total if len(inside) == len(graph) else None


graph = {
    "A": {"B": 4, "C": 3},
    "B": {"A": 4, "C": 1, "D": 5},
    "C": {"A": 3, "B": 1, "D": 7},
    "D": {"B": 5, "C": 7},
}
print(prim(graph, "A"))
```

Output:
```text
9
```

| Aspect | Kruskal | Prim |
|---|---|---|
| Input | list of edges | neighbors of each node |
| Works on | many groups that join | one growing tree |
| Time | O(E log E) | O(E log V), or O(V²) without a heap |
| Better for | few edges | many edges |

If the nodes are points in the plane and every pair can be connected, there are about V²/2 edges. Then Prim without a heap in O(V²) is the best simple choice.

### Union-find on its own

Union-find answers questions about connections that only grow:

- The first cable that closes a cycle: the first union that returns False.
- The number of groups after each new connection: the field `count`.
- Merge accounts that share an email address: union the accounts, then collect each group by its root.
- The earliest moment when everybody is connected: sort by time, and stop when `count` is 1.

It cannot remove a connection. If connections disappear and you know all events in advance, process them backwards, so that removals become unions.

### The usual mistakes

- Comparing `parent[a] == parent[b]` instead of the roots `find(a) == find(b)`.
- Joining the nodes instead of their roots in `union`.
- Not checking that the graph is connected at the end.
- Using an MST when the question is about the shortest way from one place.

### Exercise

You have n houses. You can dig a well at house i for `wells[i]`, or connect two houses with a pipe at a given price. Every house needs water. Write `water_cost(wells, pipes)`. `water_cost([1, 2, 2], [(1, 0, 1), (1, 1, 2)])` returns 3, where a pipe is (price, a, b). Hint: add one extra node.

### Solution

```python
def water_cost(wells, pipes):
    source = len(wells)
    edges = [(price, house, source) for house, price in enumerate(wells)]
    parent = list(range(len(wells) + 1))

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    total = 0
    for price, a, b in sorted(edges + pipes):
        a, b = find(a), find(b)
        if a != b:
            parent[a] = b
            total += price
    return total


print(water_cost([1, 2, 2], [(1, 0, 1), (1, 1, 2)]))
```

Output:
```text
3
```

The extra node is the ground water. A well is an edge between a house and this node. Now every house needs a connection to the source, which is an MST. The extra node turns two kinds of cost into one.

### Key points

- An MST connects all nodes with V - 1 edges at the lowest total cost. It does not give shortest paths.
- Cut property: the cheapest edge between any two groups is safe.
- Kruskal sorts the edges and joins groups with union-find. Prim grows one tree with a heap.
- Union-find with union by size and path shortening is almost O(1) per operation.
- Model one-time costs per node as edges to an extra node.

### Questions

Question: What is the difference between Prim's and Dijkstra's algorithm?
Answer: Both grow from a start node with a heap. Dijkstra orders nodes by their total distance from the start, and Prim orders them by the length of the one edge that connects them to the tree. So they answer different questions: shortest ways from one node, and the cheapest way to connect all.

Question: Why is it safe for Kruskal's algorithm to take the cheapest edge that joins two groups?
Answer: Look at the group on one side of the edge and all other nodes. All cheaper edges were already handled, so this is the cheapest edge that leaves the group. By the cut property, some minimum spanning tree contains it.

Question: How does union-find reach almost constant time?
Answer: Union by size keeps the trees low, because a node gets deeper only when its group at least doubles. Shortening the path during find moves nodes closer to the root for later calls. Together the amortized cost per operation is practically constant.

Question: A network loses connections over time, and you must report the number of groups after each loss. How can union-find help?
Answer: If all events are known in advance, start with the final state and process the losses in reverse order. Each loss becomes a union. Record the group count before each union, and output the results reversed.

## Strongly connected components and bridges
Two questions about how well a graph holds together come up in design and in interviews. In a directed graph: which nodes can all reach each other? In an undirected graph: which single connection, if it fails, cuts the network in two? Both are answered by one DFS with some extra numbers.

### Strongly connected components

In a directed graph, a **strongly connected component**, SCC, is a largest group of nodes in which every node can reach every other. Modules that import each other in a circle form such a group. If you shrink each SCC to one node, the result has no cycles, so it is a DAG. That is why SCCs are a first step for many problems on directed graphs: after shrinking, you can use a topological order.

**Kosaraju's algorithm** uses two searches. First, run DFS on the graph and write each node down when it is finished. Then reverse all edges, go through the list from the back, and collect everything that is reachable and not yet taken. Each search in the second phase gives exactly one component.

```python
def strong_groups(graph):
    seen, finished = set(), []

    def visit(node):
        seen.add(node)
        for other in graph[node]:
            if other not in seen:
                visit(other)
        finished.append(node)

    for node in graph:
        if node not in seen:
            visit(node)
    reverse = {node: [] for node in graph}
    for node, others in graph.items():
        for other in others:
            reverse[other].append(node)
    groups, taken = [], set()
    for node in reversed(finished):
        if node in taken:
            continue
        taken.add(node)
        group, stack = [], [node]
        while stack:
            current = stack.pop()
            group.append(current)
            for other in reverse[current]:
                if other not in taken:
                    taken.add(other)
                    stack.append(other)
        groups.append("".join(sorted(group)))
    return groups


graph = {"A": "B", "B": "CD", "C": "A", "D": "E", "E": "FD", "F": ""}
print(strong_groups(graph))
```

Output:
```text
['ABC', 'DE', 'F']
```

Why does this work? The node that finishes last lies in a component that no other component leads into. In the reversed graph, no edge leaves this component. So the search from that node stays inside it and finds exactly this group. Then the argument repeats with the rest. As a bonus, the groups come out in topological order. The time is O(V + E).

### Bridges

Now an undirected network. A **bridge** is an edge whose removal splits a component. Testing each edge with a new search costs O(E * (V + E)). One DFS is enough.

Number the nodes in the order in which DFS enters them: `entered[node]`. For each node compute `low[node]`, the smallest entry number that can be reached from its DFS subtree by using at most one edge that is not in the DFS tree. When you go from a node to a child and `low[child] > entered[node]`, nothing below the child has a way back to the node or above it. So the edge to the child is the only connection, and it is a bridge.

```python
def bridges(neighbors):
    entered, low, found = {}, {}, []

    def visit(node, parent):
        entered[node] = low[node] = len(entered)
        for other in neighbors[node]:
            if other == parent:
                continue
            if other in entered:
                low[node] = min(low[node], entered[other])
            else:
                visit(other, node)
                low[node] = min(low[node], low[other])
                if low[other] > entered[node]:
                    found.append(node + other)
        print(node, "entered", entered[node], "low", low[node])

    for node in neighbors:
        if node not in entered:
            visit(node, None)
    return found


print(bridges({"A": "BC", "B": "AC", "C": "ABD", "D": "CEF", "E": "DF", "F": "DE"}))
```

Output:
```text
F entered 5 low 3
E entered 4 low 3
D entered 3 low 3
C entered 2 low 0
B entered 1 low 0
A entered 0 low 0
['CD']
```

A, B and C form a cycle, and so do D, E and F. Only the edge from C to D has no second way. If two nodes can be joined by several parallel edges, skip the edge that you came by, not the parent node. Otherwise a double connection is wrongly reported as a bridge.

A **cut vertex** (also articulation point) is a node whose removal splits a component. The test is similar: a node that is not the root is a cut vertex if some child has `low[child] >= entered[node]`. The root of the DFS is one if it has at least two DFS children.

### SCC with one search

**Tarjan's algorithm** finds SCCs with the same `low` numbers and a stack of open nodes. When a node finishes with `low[node] == entered[node]`, it is the first node of its component, and everything above it on the stack belongs to the group. Only nodes that are still on the stack may lower the value. In an interview, Kosaraju is easier to explain, and Tarjan needs only one pass and no reversed graph.

### Where this is used

| Question | Tool |
|---|---|
| modules that depend on each other in a circle | SCC with more than one node |
| fewest new links so that a message reaches everyone | shrink SCCs, count groups without incoming edges |
| cables without a backup | bridges |
| servers whose failure splits the network | cut vertices |
| can all rules of the form "a or b" hold | 2-SAT, which uses SCCs |

### Use every edge once

A related classic asks for a walk that uses every **edge** exactly once, an **Euler path**. It exists in a connected undirected graph when zero or two nodes have an odd number of edges. In a directed graph, the numbers of incoming and outgoing edges must be equal at every node, except possibly one extra outgoing edge at the start and one extra incoming edge at the end. The method of Hierholzer builds it with DFS: walk until you are stuck, and write a node down when it has no unused edges left. The reversed list is the path. The task "rebuild a journey from its tickets" is exactly this. Visiting every **node** once is a different and much harder problem.

### Exercise

Given a list of directed tickets, rebuild a journey that starts in "A" and uses every ticket once. If there are several, always prefer the smaller name. `journey([("A", "C"), ("A", "B"), ("B", "A")])` returns A, B, A, C.

### Solution

```python
from collections import defaultdict


def journey(tickets):
    open_tickets = defaultdict(list)
    for start, end in sorted(tickets, reverse=True):
        open_tickets[start].append(end)
    stack, path = ["A"], []
    while stack:
        while open_tickets[stack[-1]]:
            stack.append(open_tickets[stack[-1]].pop())
        path.append(stack.pop())
    return path[::-1]


print(journey([("A", "C"), ("A", "B"), ("B", "A")]))
print(journey([("A", "B"), ("A", "C"), ("C", "A")]))
```

Output:
```text
['A', 'B', 'A', 'C']
['A', 'C', 'A', 'B']
```

The lists are sorted backwards, so `pop()` gives the smallest name in O(1). In the second call, the walk first goes to B and is stuck there. B is written down first, so it ends up at the end of the path. A simple greedy walk would fail here.

### Key points

- An SCC is a largest group in which each node reaches every other. Shrinking all SCCs gives a DAG.
- Kosaraju: finish order in the graph, then search in the reversed graph from the back of that order.
- `low` tells how far up a subtree can reach without the edge to its parent.
- Bridge: `low[child] > entered[node]`. Cut vertex: `low[child] >= entered[node]`, with a special rule for the root.
- An Euler path uses every edge once and is easy. A path through every node once is hard.

### Questions

Question: What do you get if you shrink every strongly connected component to one node, and why is it useful?
Answer: A directed graph without cycles, because a cycle between two components would make them one component. On this graph you can use a topological order and DP, for example to find which groups are not reachable from any other.

Question: How do you find all connections in a network that have no backup?
Answer: They are the bridges of the undirected graph. One DFS computes for each node the entry number and the smallest entry number reachable from its subtree. The edge to a child is a bridge when the child's low value is larger than the entry number of the node. The time is O(V + E).

Question: Why is the test for a cut vertex `>=` while the test for a bridge is `>`?
Answer: If the subtree of the child can reach the node itself but nothing above it, the edge to the child has a second way, so it is no bridge. But every way passes the node, so removing the node still cuts the subtree off.

Question: How does an Euler path differ from a Hamiltonian path?
Answer: An Euler path uses every edge exactly once. Its existence depends only on connection and on the number of edges at each node, and it is found in linear time. A Hamiltonian path visits every node once, and no polynomial method is known for it.

## Maximum flow and matching in short
A network of pipes leads from a **source** to a **sink**. Each pipe has a **capacity**, the most that can pass per second. How much can flow from the source to the sink in total? In every node between them, the inflow must equal the outflow. This is the **maximum flow** problem. You will rarely write it at work, but many tasks about assigning, separating and scheduling turn out to be flow problems, and interviewers like to see that you recognize them.

### Improve until nothing is left

Start with no flow. Find any path from the source to the sink on which every pipe has free capacity. Send as much as the tightest pipe allows. Repeat. This simple rule can get stuck with a bad early choice, so one idea is added: when you send flow through a pipe, you also create the right to send it back. The free capacity of the pipe goes down, and the capacity of the **reverse edge** goes up by the same amount. A later path can use the reverse edge, which means that it takes back a part of an earlier decision. The graph of all free capacities is the **residual graph**.

This is the method of Ford and Fulkerson. If you always take a path with the fewest edges, found by BFS, it is called **Edmonds-Karp**, and it needs O(V * E²) time in the worst case.

```python
from collections import defaultdict, deque


def max_flow(pipes, source, sink):
    free = defaultdict(lambda: defaultdict(int))
    for a, b, capacity in pipes:
        free[a][b] += capacity
        free[b][a] += 0
    total = 0
    while True:
        parent, queue = {source: None}, deque([source])
        while queue and sink not in parent:
            node = queue.popleft()
            for other, room in free[node].items():
                if room > 0 and other not in parent:
                    parent[other] = node
                    queue.append(other)
        if sink not in parent:
            return total, sorted(parent)
        path, node = [], sink
        while parent[node] is not None:
            path.append((parent[node], node))
            node = parent[node]
        amount = min(free[a][b] for a, b in path)
        for a, b in path:
            free[a][b] -= amount
            free[b][a] += amount
        total += amount
        names = source + "".join(b for _, b in reversed(path))
        print("send", amount, "along", names)


pipes = [("S", "A", 3), ("S", "B", 2), ("A", "B", 2), ("A", "T", 2), ("B", "T", 3)]
print(max_flow(pipes, "S", "T"))
```

Output:
```text
send 2 along SAT
send 2 along SBT
send 1 along SABT
(5, ['S'])
```

The entry `free[b][a] += 0` creates the reverse edge with no capacity yet. The function also returns the nodes that the last search could still reach.

### The smallest cut

A **cut** divides the nodes into a group with the source and a group with the sink. Its capacity is the sum of all pipes that lead from the first group to the second. Every unit of flow must cross the cut, so no flow can be larger than any cut. The central theorem says that the two meet: **the maximum flow equals the capacity of the smallest cut**.

You also get the cut for free. When no path is left, take all nodes that can still be reached from the source in the residual graph. All pipes that leave this group are full, and they form a smallest cut. In the example, only S itself is reachable at the end, so the cut is the two pipes that leave S, with capacity 3 + 2 = 5.

The cut answers questions such as "which cables must fail at least to separate two computers", "which bottleneck limits the traffic", and how to divide a picture into front and background at the lowest cost.

### Matching

A company has workers and jobs, and each worker can do some of the jobs. Assign as many jobs as possible, at most one per worker and one worker per job. This is **bipartite matching**. As a flow: connect the source to each worker, each worker to the jobs that they can do, and each job to the sink, all with capacity 1.

There is a shorter direct method. For each worker, look for a free job. If a job is taken, ask whether its worker can move to another job. This is the reverse edge in other words.

```python
def assign(can_do):
    worker_of = {}

    def place(worker, tried):
        for job in can_do[worker]:
            if job in tried:
                continue
            tried.add(job)
            if job not in worker_of or place(worker_of[job], tried):
                worker_of[job] = worker
                return True
        return False

    count = sum(place(worker, set()) for worker in can_do)
    return count, dict(sorted(worker_of.items()))


print(assign({"Ann": ["cook", "clean"], "Bob": ["cook"], "Cid": ["clean", "shop"]}))
```

Output:
```text
(3, {'clean': 'Ann', 'cook': 'Bob', 'shop': 'Cid'})
```

Ann takes "cook" first. Bob can only cook, so Ann moves to "clean". Cid wants "clean", but neither Ann nor Bob can move again, so Cid takes "shop". The set `tried` stops the search from asking for the same job twice. The time is O(V * E). A greedy assignment without moves would leave Bob without a job.

### Turn problems into flow

| Task | Model |
|---|---|
| assign with limits per worker | capacity of the edge from the source |
| fewest cables to cut between two nodes | smallest cut with capacity 1 per edge |
| paths that share no edge | maximum flow with capacity 1 per edge |
| paths that share no node | split each node into "in" and "out" with capacity 1 |
| choose projects that need tools, most profit | smallest cut between projects and tools |

When all capacities are whole numbers, there is a maximum flow with whole numbers, and the methods above find one. This is why flow can solve assignment problems, where half a job makes no sense.

Do not reach for flow too early. If items have a simple order, as with intervals, a greedy method is shorter. If each assignment has a cost, you need the harder **minimum cost flow** or, for small sizes, a bitmask DP.

### Exercise

Dominoes cover two neighboring cells. Some cells of a small board are blocked. Write `most_dominoes(board)`, the largest number of dominoes that fit without overlap. Hint: color the board like a chess board. `most_dominoes(["..", ".#"])` returns 1.

### Solution

```python
def most_dominoes(board):
    free = {
        (r, c) for r, row in enumerate(board) for c, v in enumerate(row) if v == "."
    }
    partner = {}

    def place(cell, tried):
        r, c = cell
        for other in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
            if other in free and other not in tried:
                tried.add(other)
                if other not in partner or place(partner[other], tried):
                    partner[other] = cell
                    return True
        return False

    return sum(place(cell, set()) for cell in free if sum(cell) % 2 == 0)


print(most_dominoes(["..", ".#"]), most_dominoes(["...", "...", "..."]))
```

Output:
```text
1 4
```

A domino always covers one white and one black cell, so white and black cells are the two sides of a matching. Whether a cell is white depends on the sum of its row and column. The number of matched pairs does not depend on the order in which the cells are tried.

### Key points

- Send flow along paths with free capacity, and add reverse capacity so that decisions can be undone.
- With BFS paths, the time is at most O(V * E²).
- The maximum flow equals the smallest cut, and the last search gives you that cut.
- Bipartite matching is flow with capacity 1, and a short recursive search solves it in O(V * E).
- Recognize the words assign, separate, disjoint paths and bottleneck.

### Questions

Question: What are reverse edges for in a maximum flow algorithm?
Answer: They let a later path cancel a part of the flow that was sent before. Without them, an early bad path can block a better solution. Sending flow along a reverse edge means that this amount is redirected to another way.

Question: How do you find the bottleneck cables of a network between two servers?
Answer: Compute the maximum flow between them. Then find all nodes that are still reachable from the source over free capacity. The cables from this group to the rest are full, and together they form a smallest cut, which has the same capacity as the maximum flow.

Question: Why can a greedy assignment of workers to jobs be worse than a matching algorithm?
Answer: Greedy gives a flexible worker a job that is the only option of someone else. A matching algorithm lets a worker move to another job when that makes room. It stops only when no chain of moves can add another pair, and then the matching is a largest one.

Question: You need two routes between offices that share no cable, so that one failure does not stop the traffic. How do you check whether they exist?
Answer: Give every cable the capacity 1 and compute the maximum flow between the offices. If it is at least 2, there are two routes without a common cable. If routes may not share a router either, split each router into an in part and an out part with an edge of capacity 1.
