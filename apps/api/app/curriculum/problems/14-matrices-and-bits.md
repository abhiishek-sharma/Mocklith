---
title: Matrices, math and bits
summary: Walk grids carefully, and use number tricks interviewers like.
---

## The number without a partner
Level: basic
Function: without_partner(numbers: int[]) -> int

Every number appears exactly twice, except one that appears once. Return that one. Try to use no extra memory.

Cases:
[2, 2, 1] => 1
[4, 1, 2, 1, 2] => 4
[7] => 7
[-3, 5, 5] => -3
[0, 9, 0] => 9

Hint: What is x XOR x? And x XOR 0?
Approach: XOR all the numbers. Equal numbers cancel out in any order, so only the single one is left. Time O(n), no extra memory.

```python
def without_partner(numbers):
    result = 0
    for number in numbers:
        result ^= number
    return result
```

## Count the primes
Level: basic
Function: count_primes(limit: int) -> int

A prime is a number above 1 that only 1 and itself divide. Return how many primes are smaller than `limit`.

Cases:
10 => 4
0 => 0
2 => 0
3 => 1
100 => 25
10000 => 1229

Hint: Testing each number alone is slow. When you find a prime, what do you know about its multiples?
Approach: The sieve of Eratosthenes. Start with all numbers marked as prime and cross out the multiples of each prime, starting at its square. Time O(n log log n), memory O(n).

```python
def count_primes(limit):
    prime = [False, False] + [True] * (limit - 2)
    for number in range(2, int(limit**0.5) + 1):
        if prime[number]:
            for multiple in range(number * number, limit, number):
                prime[multiple] = False
    return sum(prime[:limit])
```

## Turn a picture
Level: intermediate
Function: turn_picture(grid: int[][]) -> int[][]

`grid` has as many rows as columns. Return it turned by 90 degrees to the right. Try to change it in place.

Cases:
[[1, 2, 3], [4, 5, 6], [7, 8, 9]] => [[7, 4, 1], [8, 5, 2], [9, 6, 3]]
[[1]] => [[1]]
[[1, 2], [3, 4]] => [[3, 1], [4, 2]]

Hint: Two simple steps give the turn. Try them on paper with a small grid.
Approach: Flip the rows from top to bottom, then swap each cell with its partner across the main diagonal. Time O(n^2), no extra grid.

```python
def turn_picture(grid):
    grid.reverse()
    for row in range(len(grid)):
        for column in range(row):
            grid[row][column], grid[column][row] = grid[column][row], grid[row][column]
    return grid
```

## Walk in a spiral
Level: intermediate
Function: spiral_walk(grid: int[][]) -> int[]

Return all the numbers in the order of a spiral: along the top row to the right, down the last column, back along the bottom, up the first column, and then inward.

Cases:
[[1, 2, 3], [4, 5, 6], [7, 8, 9]] => [1, 2, 3, 6, 9, 8, 7, 4, 5]
[[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12]] => [1, 2, 3, 4, 8, 12, 11, 10, 9, 5, 6, 7]
[[7]] => [7]
[[1], [2], [3]] => [1, 2, 3]
[[1, 2, 3]] => [1, 2, 3]

Hint: Keep four borders and move one inward after each side.
Hint: Test a single row and a single column.
Approach: Walk the four sides of the outer ring, then move the borders inward. Before the bottom row and the left column, check that they are still inside the borders. Time O(cells).

```python
def spiral_walk(grid):
    top, bottom, left, right = 0, len(grid) - 1, 0, len(grid[0]) - 1
    walk = []
    while top <= bottom and left <= right:
        walk += grid[top][left : right + 1]
        walk += [grid[row][right] for row in range(top + 1, bottom + 1)]
        if top < bottom and left < right:
            walk += [grid[bottom][column] for column in range(right - 1, left - 1, -1)]
            walk += [grid[row][left] for row in range(bottom - 1, top, -1)]
        top, bottom, left, right = top + 1, bottom - 1, left + 1, right - 1
    return walk
```

## Paths across a grid
Level: intermediate
Function: grid_paths(blocked: int[][]) -> int

You start in the top left cell and move only right or down. Cells with 1 are blocked and cells with 0 are free. Return the number of different ways to the bottom right cell.

Cases:
[[0, 0, 0], [0, 1, 0], [0, 0, 0]] => 2
[[0, 1], [0, 0]] => 1
[[1]] => 0
[[0]] => 1
[[0, 0, 0], [0, 0, 0], [0, 0, 0]] => 6
[[0, 1], [1, 0]] => 0

Hint: You can only enter a cell from above or from the left.
Approach: The ways to a free cell are the ways to the cell above plus the ways to the cell on the left. A blocked cell has 0 ways. One row of memory is enough. Time O(cells).

```python
def grid_paths(blocked):
    ways = [1] + [0] * (len(blocked[0]) - 1)
    for row in blocked:
        for column, wall in enumerate(row):
            if wall:
                ways[column] = 0
            elif column:
                ways[column] += ways[column - 1]
    return ways[-1]
```
