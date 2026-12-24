---
title: Greedy and intervals
summary: Sort well, take the best safe step and prove why it is safe.
---

## Join overlapping ranges
Level: intermediate
Function: join_ranges(ranges: int[][]) -> int[][]

Each range has a start and an end. Join all ranges that overlap or touch, and return the result sorted by start.

Cases:
[[1, 3], [2, 6], [8, 10], [15, 18]] => [[1, 6], [8, 10], [15, 18]]
[[1, 4], [4, 5]] => [[1, 5]]
[[1, 4], [0, 4]] => [[0, 4]]
[] => []
[[1, 10], [2, 3], [4, 5]] => [[1, 10]]

Hint: In which order should you look at the ranges?
Hint: The new end is not always the end of the later range.
Approach: Sort by start. If a range starts before or at the end of the last joined one, stretch that end if needed. Otherwise start a new one. Time O(n log n).

```python
def join_ranges(ranges):
    joined = []
    for start, end in sorted(ranges):
        if joined and start <= joined[-1][1]:
            joined[-1][1] = max(joined[-1][1], end)
        else:
            joined.append([start, end])
    return joined
```

## Reach the last position
Level: intermediate
Function: can_reach_end(jumps: int[]) -> bool

You start at position 0. `jumps[i]` is the longest jump you may make from position `i`. Return true if you can reach the last position.

Cases:
[2, 3, 1, 1, 4] => true
[3, 2, 1, 0, 4] => false
[0] => true
[1, 0, 1] => false
[2, 0, 0] => true

Hint: Do not try every jump. Track only the farthest position you can reach.
Approach: Walk along the list and keep the farthest reachable position. If you ever stand beyond it, the end cannot be reached. Time O(n).

```python
def can_reach_end(jumps):
    farthest = 0
    for position, jump in enumerate(jumps):
        if position > farthest:
            return False
        farthest = max(farthest, position + jump)
    return True
```

## Most meetings in one room
Level: intermediate
Function: most_meetings(meetings: int[][]) -> int

Each meeting is a pair of start and end time. One may start exactly when another ends. Return the largest number of meetings that can take place in one room.

Cases:
[[1, 3], [2, 4], [3, 5]] => 2
[[0, 6], [1, 4], [3, 5], [5, 7], [8, 9], [5, 9]] => 3
[] => 0
[[1, 10], [2, 3], [4, 5]] => 2
[[1, 2], [1, 2]] => 1

Hint: Sorting by start or by length can fail. What leaves the most time for the rest?
Approach: Sort by end time and take each meeting that starts at or after the last end. The one that ends first is always safe, because swapping it in never blocks more later meetings. Time O(n log n).

```python
def most_meetings(meetings):
    count, free_from = 0, float("-inf")
    for start, end in sorted(meetings, key=lambda meeting: meeting[1]):
        if start >= free_from:
            count += 1
            free_from = end
    return count
```

## Where to start the round trip
Level: advanced
Function: round_trip_start(fuel: int[], cost: int[]) -> int

The stations stand in a circle. At station `i` you get `fuel[i]`, and driving on to the next station uses `cost[i]`. You start with an empty tank. Return the station from which you can drive the full circle, or -1 if there is none. There is never more than one.

Cases:
[1, 2, 3, 4, 5], [3, 4, 5, 1, 2] => 3
[2, 3, 4], [3, 4, 3] => -1
[5], [4] => 0
[3, 1, 1], [1, 2, 2] => 0
[5, 1, 2, 3, 4], [4, 4, 1, 5, 1] => 4

Hint: If the total fuel is less than the total cost, no start works.
Hint: If you run out between A and B, can any station between them work?
Approach: Drive once around and add up fuel minus cost. When the tank drops below zero, no station so far can be the start, so try the next one. The total decides whether an answer exists. Time O(n).

```python
def round_trip_start(fuel, cost):
    if sum(fuel) < sum(cost):
        return -1
    start = tank = 0
    for i, (gain, loss) in enumerate(zip(fuel, cost)):
        tank += gain - loss
        if tank < 0:
            start, tank = i + 1, 0
    return start
```
