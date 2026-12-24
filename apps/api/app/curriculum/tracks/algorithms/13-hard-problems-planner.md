---
title: Hard problems and a delivery planner
level: advanced
---

## Recognize an NP-hard problem
So far, every problem had a fast algorithm if you found the right idea. For some problems nobody knows one, and most experts believe that none exists. You should recognize them, so that you do not search for a fast exact solution, and so that you can offer something useful instead.

### The classes in plain words

A **decision problem** has the answer yes or no. "Is there a tour of length at most 100?" is one.

- **P** contains the decision problems that can be solved in polynomial time, such as O(n²).
- **NP** contains the decision problems for which a yes answer can be **checked** in polynomial time, if somebody gives you a proof. For the tour, the proof is the tour itself: add up its length. Every problem in P is also in NP.
- A problem is **NP-hard** if every problem in NP can be translated into it in polynomial time. So it is at least as hard as all of them.
- **NP-complete** means NP-hard and in NP.

NP does not stand for "not polynomial". It stands for nondeterministic polynomial time. Whether P equals NP is an open question. If one NP-complete problem had a polynomial algorithm, all of them would have one.

Checking is easy and finding is hard. The difference shows in this small program for the subset sum problem:

```python
from itertools import combinations


def check(numbers, goal, proof):
    return sum(numbers[i] for i in proof) == goal and len(set(proof)) == len(proof)


def find(numbers, goal):
    tried = 0
    for size in range(len(numbers) + 1):
        for proof in combinations(range(len(numbers)), size):
            tried += 1
            if check(numbers, goal, proof):
                return proof, tried
    return None, tried


numbers = [27, 41, 8, 33, 59, 12, 70, 19, 46, 3]
print(find(numbers, 170))
print(find(numbers, 317))
```

Output:
```text
((1, 4, 6), 107)
(None, 1024)
```

One check takes n steps. Showing that no subset works took all 2^10 tries here.

### How to show that a problem is hard

Use a **reduction**. Take a problem that is known to be hard, and show how to turn each of its inputs into an input of your problem, so that the answers are the same. Then a fast solution of your problem would also solve the known one. The direction matters: from the known hard problem **to** yours. The other direction shows nothing.

Example: a set of nodes is **independent** if no two of them are joined by an edge. A set is a **vertex cover** if every edge has at least one end in it. A set is independent exactly when all other nodes form a vertex cover. So a fast algorithm for one would give a fast algorithm for the other.

### Small changes, large effect

Interview questions are often close to a hard problem. Compare:

| Polynomial | NP-hard |
|---|---|
| shortest path | longest path without repeated nodes |
| a walk that uses every edge once | a walk that visits every node once |
| minimum spanning tree | shortest tour through all nodes |
| can the graph be colored with 2 colors | can it be colored with 3 colors |
| matching workers and jobs, in pairs | matching in groups of three |
| knapsack with fractions of items | knapsack with whole items |
| independent set in a tree | independent set in a general graph |
| rules with two parts each (2-SAT) | rules with three parts each (3-SAT) |

### What to do with a hard problem

1. **Check the size.** For n up to 20, a bitmask DP works. For 40, **meet in the middle** can work: split the input into two halves, list all 2^20 results of each half, and combine them.
2. **Look for special structure.** The input may be a tree, a line of intervals, or a graph with few cycles. Small numbers make knapsack easy.
3. **Search with pruning.** Branch and bound, or a ready solver for constraints or integer programs, solves many real inputs.
4. **Accept a nearly best answer.** An **approximation algorithm** gives a guarantee. A **heuristic**, such as greedy with later improvement, gives none but is often good.

Meet in the middle for the subset sum closest to a goal, but not above it:

```python
from bisect import bisect_right


def best_sum(numbers, limit):
    def sums(part):
        result = {0}
        for number in part:
            result |= {s + number for s in result}
        return result

    half = len(numbers) // 2
    right = sorted(sums(numbers[half:]))
    best = 0
    for left in sums(numbers[:half]):
        if left <= limit:
            best = max(best, left + right[bisect_right(right, limit - left) - 1])
    return best


print(best_sum([27, 41, 8, 33, 59, 12, 70, 19, 46, 3], 171))
print(best_sum([10**9 + i * i for i in range(30)], 7 * 10**9 + 50))
```

Output:
```text
171
6000004231
```

Instead of 2^30 subsets, it builds two lists of 2^15 and does one binary search per entry. The large numbers would make the knapsack table impossible.

And an approximation with a proof: to find a small vertex cover, take any edge that is not covered and put **both** of its ends into the cover. Repeat. Every cover needs at least one end of each edge that you took, and these edges share no node. So your cover is at most twice as large as the best one.

### What to say in an interview

"This looks like the traveling salesman problem, which is NP-hard, so I do not expect a polynomial exact solution. How large can n be?" That sentence shows knowledge and leads to a plan. Do not claim that a problem is unsolvable. NP-hard problems can be solved, just not quickly for all large inputs. Truly unsolvable are **undecidable** problems, such as deciding for every program whether it will stop.

### Exercise

You must place exams in as few time slots as possible. Two exams with a common student may not be in the same slot. Which known problem is this? Give a simple method for a good plan, and write `slots(exams, conflicts)`.

### Solution

It is **graph coloring**: exams are nodes, conflicts are edges, slots are colors. Finding the fewest colors is NP-hard. A greedy method handles the exams with the most conflicts first and gives each one the first slot that is free.

```python
def slots(exams, conflicts):
    others = {exam: set() for exam in exams}
    for a, b in conflicts:
        others[a].add(b)
        others[b].add(a)
    plan = {}
    for exam in sorted(exams, key=lambda e: -len(others[e])):
        used = {plan[o] for o in others[exam] if o in plan}
        plan[exam] = next(s for s in range(len(exams)) if s not in used)
    return plan


print(slots("ABCDE", ["AB", "AC", "BC", "CD", "DE"]))
```

Output:
```text
{'C': 0, 'A': 1, 'B': 2, 'D': 1, 'E': 0}
```

The result uses 3 slots, and A, B and C all conflict with each other, so fewer are impossible here. In general the greedy plan needs at most one slot more than the largest number of conflicts of an exam.

### Key points

- P: solved quickly. NP: a yes answer is checked quickly. NP-hard: at least as hard as everything in NP.
- To show that a problem is hard, reduce a known hard problem to it.
- Longest path, visiting every node once, 3-coloring and whole item knapsack are hard, while their close relatives are easy.
- Options: small n, special structure, pruned search, approximation, heuristic.
- NP-hard is not the same as unsolvable.

### Questions

Question: What does it mean that a problem is in NP?
Answer: If the answer is yes, there is a proof that can be checked in polynomial time, such as the tour itself for a question about a tour. It does not mean that the problem needs exponential time. All problems in P are also in NP.

Question: Your manager wants the perfect route for 200 deliveries. What do you answer?
Answer: Finding the best tour is NP-hard in general, so a perfect result cannot be promised for every input in a short time. Good heuristics get close to the best tour quickly, and a lower bound tells how close. Also ask about real limits such as time windows, which matter more than the last percent.

Question: How do you show that your new problem is NP-hard?
Answer: Choose a known NP-hard problem and translate any of its inputs into your problem in polynomial time so that the answers agree. Then a fast algorithm for your problem would solve the known one. Translating your problem into the known one shows nothing about its hardness.

Question: Knapsack has a DP solution in O(n * capacity). Why is it still called NP-hard?
Answer: The capacity is written with only log(capacity) digits, so this time is exponential in the length of the input. The algorithm is pseudo-polynomial. It is fast when the numbers are small and useless when they are very large.

## Build a delivery planner: roads and distances
This lesson and the next build one program from the parts of this course. A small delivery service has a depot and a list of stops. The program reads a road map, computes the travel times between all places that matter, and plans a round trip. You will see how to combine algorithms, how to check input, and how to test the parts.

### Requirements first

Write down what goes in, what comes out, and how large it is:

- Input: a text with one road per line, `from to minutes`, and some roads are one way. A list of stops. The map has up to 50,000 places, and a tour has up to 15 or perhaps 80 stops.
- Output: the order of the stops, the total time, and the full path along the roads.
- Errors: unknown stop, stop that cannot be reached, a line that cannot be read.

This splits the work into two parts. First, shortest travel times between the stops on the large map. Second, the best order of the few stops. The second part never looks at the map. It works on a small table of times.

### Read the map

```python
def read_roads(text):
    graph = {}
    for number, line in enumerate(text.splitlines(), 1):
        line = line.split("#")[0].strip()
        if not line:
            continue
        parts = line.split()
        try:
            start, end, minutes = parts[0], parts[1], int(parts[2])
            one_way = parts[3:] == ["oneway"]
        except (IndexError, ValueError):
            raise ValueError(f"line {number}: cannot read {line!r}") from None
        if minutes < 0:
            raise ValueError(f"line {number}: negative time")
        graph.setdefault(start, []).append((end, minutes))
        graph.setdefault(end, [])
        if not one_way:
            graph[end].append((start, minutes))
    return graph


print(read_roads("depot park 4\npark mill 3 oneway  # bridge"))
try:
    read_roads("depot park 4\npark mill three")
except ValueError as error:
    print(error)
```

Output:
```text
{'depot': [('park', 4)], 'park': [('depot', 4), ('mill', 3)], 'mill': []}
line 2: cannot read 'park mill three'
```

Two details matter. The end of a one way road must also exist as a node, even if no road leaves it. That is what the `setdefault` with an empty list is for. And a negative time is rejected here, because Dijkstra's algorithm depends on it. Check a condition where the data enters, not deep inside the algorithm.

### One search per stop

You need the time from each stop to every other stop. Which algorithm? Floyd-Warshall on 50,000 places is impossible, because it needs V³ steps. Dijkstra from each of the few stops costs about stops * E log V, which is fine. It can also stop early, when all wanted places are final.

```python
import heapq


def travel(graph, start, wanted):
    distance, parent = {start: 0}, {start: None}
    heap, open_goals = [(0, start)], set(wanted)
    while heap and open_goals:
        far, place = heapq.heappop(heap)
        if far > distance[place]:
            continue
        open_goals.discard(place)
        for other, minutes in graph[place]:
            new = far + minutes
            if new < distance.get(other, float("inf")):
                distance[other], parent[other] = new, place
                heapq.heappush(heap, (new, other))
    if open_goals:
        raise ValueError(f"no way from {start} to {sorted(open_goals)}")
    return {goal: distance[goal] for goal in wanted}, parent


def way(parent, goal):
    places = []
    while goal is not None:
        places.append(goal)
        goal = parent[goal]
    return places[::-1]


graph = {
    "depot": [("park", 4), ("mill", 9)],
    "park": [("depot", 4), ("mill", 3)],
    "mill": [("depot", 9), ("school", 2)],
    "school": [("mill", 2)],
}
times, parent = travel(graph, "depot", ["school", "mill"])
print(times, way(parent, "school"))
```

Output:
```text
{'school': 9, 'mill': 7} ['depot', 'park', 'mill', 'school']
```

The function fails loudly when a stop cannot be reached. If it returned infinity, the planner would later produce a strange tour, and the reason would be hard to find.

The parents belong to one start. To draw the final route, keep the parents of every search, or run the search again for the 15 legs of the final tour. The second option saves memory: 15 dictionaries with 50,000 entries each are not needed.

### The table for the planner

The rest of the program works with positions instead of names. Position 0 is the depot. `table[i][j]` is the time from place i to place j.

```python
def build_table(graph, places, travel):
    unknown = [place for place in places if place not in graph]
    if unknown:
        raise ValueError(f"unknown places: {unknown}")
    if len(set(places)) != len(places):
        raise ValueError("a place appears twice")
    rows = []
    for start in places:
        times, _ = travel(graph, start, places)
        rows.append([times[place] for place in places])
    return rows


def fake_travel(graph, start, wanted):
    return {place: abs(graph[place] - graph[start]) for place in wanted}, {}


line = {"depot": 0, "park": 4, "mill": 7, "school": 9}
for row in build_table(line, ["depot", "school", "park"], fake_travel):
    print(row)
```

Output:
```text
[0, 9, 4]
[9, 0, 5]
[4, 5, 0]
```

`travel` is passed in as a parameter. So the test can use a fake version in which the places lie on a line and the times are easy to see. This kind of separation lets you test each part alone.

With one way roads the table is not symmetric: the way back can take longer. Write this down, because some methods for the second part need symmetry.

### Test the search against a slow method

As in the first chapter, compare with a simple method that is clearly right. For small random maps, Floyd-Warshall in five lines gives all distances, and the results must be equal. Use a random generator with a fixed seed, so that a failure can be repeated. Also test the border cases by hand: a stop that equals the start, two roads between the same places, a place without roads, and a place that can only be reached through a one way road.

### Exercise

The service wants to know which places on the map can be reached from the depot within a time limit, for example for an area with free delivery. Write `within(graph, start, limit)`, which returns the names in sorted order. What do you change in the search?

### Solution

```python
import heapq


def within(graph, start, limit):
    distance, heap = {start: 0}, [(0, start)]
    while heap:
        far, place = heapq.heappop(heap)
        if far > distance[place]:
            continue
        for other, minutes in graph[place]:
            new = far + minutes
            if new <= limit and new < distance.get(other, limit + 1):
                distance[other] = new
                heapq.heappush(heap, (new, other))
    return sorted(distance)


graph = {"depot": [("park", 4), ("mill", 9)], "park": [("mill", 3)], "mill": []}
print(within(graph, "depot", 7), within(graph, "depot", 5))
```

Output:
```text
['depot', 'mill', 'park'] ['depot', 'park']
```

Places beyond the limit are never put into the heap, so the search explores only the area around the depot. Its cost depends on the size of that area and not on the whole map.

### Key points

- Write down input, output, sizes and errors before you choose algorithms.
- Reduce the large map to a small table of times between the stops.
- Run Dijkstra from each stop and stop when all goals are final.
- Check conditions such as "no negative time" where data enters the program.
- Pass functions as parameters so that parts can be tested alone, and compare with a slow method.

### Questions

Question: The map has 50,000 places and the tour has 15 stops. Why Dijkstra per stop and not Floyd-Warshall?
Answer: Floyd-Warshall needs V³ steps and V² memory, which is far too much for 50,000 places. Only distances between 15 stops are needed. So 15 runs of Dijkstra, each about E log V, do the job, and they can end early.

Question: Why does the reader reject negative travel times instead of letting the search handle them?
Answer: Dijkstra's algorithm gives wrong results with negative edges and does not notice. Checking at the entrance gives a clear message with the line number, and the rest of the program can rely on the condition.

Question: How would you test the shortest path part without knowing the right answers?
Answer: Generate small random maps with a fixed seed and compare the results with a simple method such as Floyd-Warshall. Also check properties: the time to itself is 0, and no detour over a third place is shorter than the reported time.

Question: Why is it better to raise an error for an unreachable stop than to return infinity?
Answer: Infinity would flow into the next part and lead to a strange plan or a wrong total far away from the cause. An error at the place where the problem is found names the start and the stop, so the user can fix the input.

## Build a delivery planner: order the stops
The first part gave you a table with the travel times between the depot, position 0, and all stops. Now find a round trip that starts at the depot, visits each stop once and comes back. This is the traveling salesman problem, so it is NP-hard. The size decides: exact for few stops, a heuristic for many.

### Exact for few stops

This is the bitmask DP from the earlier chapter, extended by one thing: it remembers the previous stop, so that the order can be rebuilt.

```python
def exact_tour(table):
    n = len(table)
    best = {(1, 0): (0, None)}
    for mask in range(1, 1 << n, 2):
        for last in range(n):
            if (mask, last) not in best:
                continue
            time = best[mask, last][0]
            for stop in range(1, n):
                if mask >> stop & 1:
                    continue
                key, new = (mask | 1 << stop, stop), time + table[last][stop]
                if key not in best or new < best[key][0]:
                    best[key] = (new, last)
    mask = (1 << n) - 1
    last = min(range(1, n), key=lambda i: best[mask, i][0] + table[i][0])
    total, tour = best[mask, last][0] + table[last][0], [0]
    while last:
        tour.append(last)
        mask, last = mask ^ 1 << last, best[mask, last][1]
    return total, [*tour, 0][::-1]


table = [
    [0, 5, 9, 7, 3], [5, 0, 4, 8, 6], [9, 4, 0, 5, 8],
    [7, 8, 5, 0, 4], [3, 6, 8, 4, 0],
]
print(exact_tour(table))
```

Output:
```text
(21, [0, 4, 3, 2, 1, 0])
```

The masks always contain the depot, so they are odd numbers, and the loop skips the even ones. The time is O(2^n * n²). In plain Python this is comfortable up to about 12 to 15 stops. The method does not need a symmetric table, so one way roads are fine.

### A first tour for many stops

The **nearest neighbor** heuristic always drives to the closest stop that is still open. It is a greedy rule, and it has no exchange argument. Early steps look good, and at the end the driver must cover long ways to stops that were left behind. Still, it gives a usable tour in O(n²), and a start for something better.

### Improve with 2-opt

If two parts of a tour cross on the map, you can uncross them: take a part of the tour and reverse it. **2-opt** tries all such reversals and keeps each one that makes the tour shorter, until none helps. Repeatedly moving to a better neighbor is called **local search**.

Reversing the part from i to j replaces only two legs, if the table is symmetric. So the change can be computed in O(1), without adding up the whole tour.

```python
def nearest_first(table):
    tour, left = [0], set(range(1, len(table)))
    while left:
        following = min(sorted(left), key=lambda stop: table[tour[-1]][stop])
        left.remove(following)
        tour.append(following)
    return [*tour, 0]


def length(table, tour):
    return sum(table[a][b] for a, b in zip(tour, tour[1:]))


def two_opt(table, tour):
    improved = True
    while improved:
        improved = False
        for i in range(1, len(tour) - 2):
            for j in range(i + 1, len(tour) - 1):
                a, b, c, d = tour[i - 1], tour[i], tour[j], tour[j + 1]
                if table[a][c] + table[b][d] < table[a][b] + table[c][d]:
                    tour[i : j + 1] = reversed(tour[i : j + 1])
                    improved = True
    return tour


places = [(0, 0), (6, 1), (1, 5), (5, 6), (2, 1), (6, 4), (0, 3), (3, 3)]
table = [[abs(a - c) + abs(b - d) for c, d in places] for a, b in places]
first = nearest_first(table)
print(length(table, first), first)
better = two_opt(table, first[:])
print(length(table, better), better)
```

Output:
```text
30 [0, 4, 7, 6, 2, 3, 5, 1, 0]
28 [0, 4, 7, 1, 5, 3, 2, 6, 0]
```

The loop ends, because the tour gets strictly shorter with each change and there are only finitely many tours. It ends in a **local optimum**: no single reversal helps, but a better tour may exist. A common remedy is to start from several different tours and keep the best result.

### How good is the result?

Without the best answer, you can still give a **lower bound**. Remove one leg from any round trip, and what remains connects all places without a cycle. So it is a spanning tree, and it cannot be shorter than the minimum spanning tree. Therefore every tour is at least as long as the MST. If the MST has length 20 and your tour has 24, the best tour is at most 4 shorter.

For symmetric tables that obey the triangle rule (a detour is never shorter), walking around the MST and skipping repeated places gives a tour of at most twice the best length. The table from the first part always obeys the triangle rule, because it holds shortest times.

### Put it together

```python
from itertools import permutations


def slow_tour(table):
    stops = range(1, len(table))
    tours = ([0, *order, 0] for order in permutations(stops))
    return min((sum(table[a][b] for a, b in zip(t, t[1:])), t) for t in tours)


def plan(table, exact, quick, exact_limit=12):
    if len(table) <= 1:
        return 0, [0]
    method = exact if len(table) - 1 <= exact_limit else quick
    total, tour = method(table)
    assert sorted(tour[:-1]) == list(range(len(table)))
    assert total == sum(table[a][b] for a, b in zip(tour, tour[1:]))
    return total, tour


table = [[0, 2, 9], [1, 0, 6], [8, 7, 0]]
print(plan(table, exact=slow_tour, quick=None))
print(plan([[0]], exact=slow_tour, quick=None))
```

Output:
```text
(16, [0, 1, 2, 0])
(0, [0])
```

`plan` gets both methods as parameters. In the real program, `exact` is `exact_tour`, and `quick` runs nearest neighbor and then 2-opt. Here the slow method stands in for the exact one. The two assertions check any result, whichever method made it: each place occurs once, and the total is correct. Such checks are cheap compared with the search, and they catch most mistakes. In the tests, compare `exact_tour` with `slow_tour` on random tables with up to 7 stops, and check that the heuristic is never shorter than the exact result.

### What real life adds

- **Time windows and capacity.** They become part of the state or reject a change in the local search. Local search accepts new rules more easily than the DP.
- **Several drivers.** First group the stops, then plan each group, then move stops between groups.
- **One way roads.** Reversing a part also changes the times inside it, so 2-opt must add up the reversed part. Moving a single stop to another place in the tour works without this problem.
- **A time limit.** Local search always has a valid tour, so you can stop it at any moment.

### Exercise

Add another move to the local search: take one stop out of the tour and put it at the best other place. Write `move_stops(table, tour)`, which repeats this until nothing improves. It should also work for a table that is not symmetric.

### Solution

```python
def length(table, tour):
    return sum(table[a][b] for a, b in zip(tour, tour[1:]))


def move_stops(table, tour):
    best = length(table, tour)
    improved = True
    while improved:
        improved = False
        for stop in tour[1:-1]:
            rest = [place for place in tour if place != stop]
            for i in range(1, len(rest)):
                option = [*rest[:i], stop, *rest[i:]]
                if length(table, option) < best:
                    tour, best = option, length(table, option)
                    improved = True
    return best, tour


table = [[0, 2, 9, 4], [9, 0, 3, 9], [2, 9, 0, 8], [9, 1, 9, 0]]
start = [0, 1, 2, 3, 0]
print(length(table, start), move_stops(table, start))
```

Output:
```text
22 (10, [0, 3, 1, 2, 0])
```

The version adds up each option completely, which costs O(n) per option and O(n³) per round. That is simple and safe for a first version. The faster way compares only the three legs that change. The depot is never moved, since `rest[0]` and the last entry stay in place.

### Key points

- Choose by size: bitmask DP for up to about 12 to 15 stops, heuristic plus local search above that.
- Nearest neighbor gives a first tour, and 2-opt removes crossings by reversing parts.
- Local search ends in a local optimum and can be stopped at any time with a valid result.
- The minimum spanning tree is a lower bound for every tour.
- Check every plan: each place once, and the total recomputed.

### Questions

Question: Why does the planner use two different methods for the order of the stops?
Answer: The exact DP needs O(2^n * n²) time, which explodes above about 15 stops, but gives the best tour for small inputs. For more stops, a heuristic with local search gives a good tour quickly without a guarantee. The size of the input decides.

Question: How can you judge a heuristic tour if you do not know the best one?
Answer: Compare it with a lower bound. The minimum spanning tree over the places is never longer than the best tour, because removing one leg from a tour leaves a spanning tree. The gap between the two values limits how much could still be won.

Question: What is a local optimum, and how can a local search get out of it?
Answer: A solution that no single allowed change improves, although a better one exists elsewhere. You can start again from other first solutions, use additional kinds of changes, or accept a slightly worse solution from time to time, as simulated annealing does.

Question: Why must 2-opt be changed when roads are one way?
Answer: Reversing a part of the tour drives it in the opposite direction. With one way roads the times in the two directions differ, so the inner legs change as well. The short formula with two legs is then wrong, and the reversed part must be added up again.
