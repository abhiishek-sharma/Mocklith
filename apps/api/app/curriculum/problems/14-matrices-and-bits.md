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

## Ones in every binary number
Level: basic
Function: ones_up_to(last: int) -> int[]

Written in binary, 5 is 101 and has two ones. Return a list with the number of ones for every whole number from 0 to `last`, both included. `last` is zero or more. Try to use earlier results instead of looking at every bit again.

Cases:
3 => [0, 1, 1, 2]
6 => [0, 1, 1, 2, 1, 2, 2]
0 => [0]
1 => [0, 1]
8 => [0, 1, 1, 2, 1, 2, 2, 3, 1]
16 => [0, 1, 1, 2, 1, 2, 2, 3, 1, 2, 2, 3, 2, 3, 3, 4, 1]
100 => [0, 1, 1, 2, 1, 2, 2, 3, 1, 2, 2, 3, 2, 3, 3, 4, 1, 2, 2, 3, 2, 3, 3, 4, 2, 3, 3, 4, 3, 4, 4, 5, 1, 2, 2, 3, 2, 3, 3, 4, 2, 3, 3, 4, 3, 4, 4, 5, 2, 3, 3, 4, 3, 4, 4, 5, 3, 4, 4, 5, 4, 5, 5, 6, 1, 2, 2, 3, 2, 3, 3, 4, 2, 3, 3, 4, 3, 4, 4, 5, 2, 3, 3, 4, 3, 4, 4, 5, 3, 4, 4, 5, 4, 5, 5, 6, 2, 3, 3, 4, 3]

Hint: What happens to the binary form of a number when you halve it and drop the rest?
Approach: The number n has the same bits as n // 2 plus its own last bit, and the answer for n // 2 is already in the list. So each entry takes one step: time O(n), with no extra memory besides the answer. Counting the bits of each number alone takes O(n log n).

```python
def ones_up_to(last):
    ones = [0]
    for number in range(1, last + 1):
        ones.append(ones[number // 2] + number % 2)
    return ones
```

## Column letters of a big table
Level: basic
Function: column_letters(number: int) -> string

In many table programs, the columns are named A, B, up to Z, then AA, AB, up to AZ, then BA and so on, and after ZZ comes AAA. Return the name of column `number`, counted from 1.

Cases:
3 => "C"
30 => "AD"
1 => "A"
26 => "Z"
27 => "AA"
52 => "AZ"
703 => "AAA"
2000000000 => "FLHOMVX"

Hint: It looks like a number system with 26 digits, but one digit is missing. Which one?
Approach: Take the letters from the back: the remainder by 26 gives the last letter, and the quotient goes on. Because there is no letter for 0, subtract 1 before each division, so that A is 0 and Z is 25. Time O(log n). Without the subtraction, the names break at 26, 52 and all other multiples of 26, so test these.

```python
def column_letters(number):
    letters = ""
    while number:
        number, place = divmod(number - 1, 26)
        letters = chr(ord("A") + place) + letters
    return letters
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

## Switch off whole rows and columns
Level: intermediate
Function: switch_off(panel: int[][]) -> int[][]

`panel` holds the brightness of lamps in rows and columns. For each lamp that has brightness 0 at the start, set its whole row and its whole column to 0. Return the panel. Only the zeros from the start count, not the ones you write. Try to use no memory that grows with the panel. There is at least one lamp.

Cases:
[[3, 1, 2], [4, 0, 5], [6, 7, 8]] => [[3, 0, 2], [0, 0, 0], [6, 0, 8]]
[[1, 2], [3, 4]] => [[1, 2], [3, 4]]
[[0]] => [[0]]
[[5, 0, 5]] => [[0, 0, 0]]
[[0, 1], [1, 1], [1, 1]] => [[0, 0], [0, 1], [0, 1]]
[[1, 1, 1], [0, 1, 1], [1, 1, 0]] => [[0, 1, 0], [0, 0, 0], [0, 0, 0]]
[[-1, 2, 3, 0], [4, 5, 6, 7], [0, 8, 9, 1]] => [[0, 0, 0, 0], [0, 5, 6, 0], [0, 0, 0, 0]]
[[0, 11, 22, 33, 7, 18, 29, 3, 14, 25], [7, 18, 29, 3, 14, 25, 36, 10, 21, 32], [14, 25, 36, 10, 21, 32, 6, 17, 28, 2], [21, 32, 6, 17, 28, 2, 13, 24, 35, 9], [28, 2, 13, 24, 35, 9, 20, 31, 5, 16], [35, 9, 20, 31, 5, 16, 27, 1, 12, 23], [5, 16, 27, 1, 12, 23, 34, 8, 19, 30], [12, 23, 34, 8, 19, 30, 4, 15, 26, 0], [19, 30, 4, 15, 26, 0, 11, 22, 33, 7]] => [[0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 18, 29, 3, 14, 0, 36, 10, 21, 0], [0, 25, 36, 10, 21, 0, 6, 17, 28, 0], [0, 32, 6, 17, 28, 0, 13, 24, 35, 0], [0, 2, 13, 24, 35, 0, 20, 31, 5, 0], [0, 9, 20, 31, 5, 0, 27, 1, 12, 0], [0, 16, 27, 1, 12, 0, 34, 8, 19, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]]

Hint: If you write zeros at once, which problem do you get later?
Hint: You need one mark per row and per column. Is there room for them in the panel itself?
Approach: Use the first row and the first column as the notebook. First remember whether they hold a zero themselves. Then, for each inner zero, set the first cell of its row and of its column to 0. In a second pass, clear every inner cell whose row or column is marked, and at the very end the first row and column if needed. Time O(cells), memory O(1). With two sets for rows and columns, the same idea is easier and needs O(rows + columns) memory.

```python
def switch_off(panel):
    rows, columns = len(panel), len(panel[0])
    first_row_dark = 0 in panel[0]
    first_column_dark = any(row[0] == 0 for row in panel)
    for r in range(1, rows):
        for c in range(1, columns):
            if panel[r][c] == 0:
                panel[r][0] = panel[0][c] = 0
    for r in range(1, rows):
        for c in range(1, columns):
            if panel[r][0] == 0 or panel[0][c] == 0:
                panel[r][c] = 0
    if first_row_dark:
        panel[0] = [0] * columns
    if first_column_dark:
        for row in panel:
            row[0] = 0
    return panel
```

## One day on the moss field
Level: intermediate
Function: moss_field(field: int[][], days: int) -> int[][]

In `field`, 1 is a cell with moss and 0 is a bare cell. The neighbours of a cell are the up to eight cells around it. Each day, all cells change at the same moment: moss stays only if it has two or three neighbours with moss, and a bare cell grows moss only if exactly three neighbours have moss. Return the field after `days` days. `days` is zero or more, and the field has at least one cell.

Cases:
[[0, 1, 0], [0, 1, 0], [0, 1, 0]], 1 => [[0, 0, 0], [1, 1, 1], [0, 0, 0]]
[[1, 1], [1, 0]], 1 => [[1, 1], [1, 1]]
[[1]], 1 => [[0]]
[[0, 1], [1, 0]], 0 => [[0, 1], [1, 0]]
[[1, 1, 1, 1]], 2 => [[0, 0, 0, 0]]
[[0, 1, 0, 0, 0], [0, 0, 1, 0, 0], [1, 1, 1, 0, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0]], 4 => [[0, 0, 0, 0, 0], [0, 0, 1, 0, 0], [0, 0, 0, 1, 0], [0, 1, 1, 1, 0], [0, 0, 0, 0, 0]]
[[0, 0, 1, 1, 0, 0, 0, 1], [1, 1, 0, 0, 1, 1, 1, 0], [0, 0, 0, 0, 0, 0, 0, 0], [1, 0, 1, 1, 0, 1, 0, 1], [0, 1, 0, 0, 1, 0, 1, 0], [0, 0, 1, 1, 0, 0, 0, 1], [1, 1, 0, 0, 1, 1, 1, 0], [0, 0, 0, 0, 0, 0, 0, 0]], 6 => [[0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 1, 0, 0, 0, 0], [0, 1, 1, 1, 0, 0, 0, 0], [0, 1, 0, 1, 1, 0, 1, 1], [0, 0, 1, 1, 1, 1, 0, 1], [0, 0, 0, 0, 1, 1, 0, 0], [0, 1, 1, 1, 0, 0, 0, 0]]

Hint: What goes wrong if you change the cells one after the other in the same field?
Approach: Build the next field from the old one, so every cell sees the old neighbours. For each cell, add up the moss around it and use the rule. Time O(cells) per day, memory O(cells). To work in place, store the new state in a second bit of each cell and shift all cells at the end. For a field without borders where little is alive, keep only a set of the living cells.

```python
def moss_field(field, days):
    rows, columns = len(field), len(field[0])

    def grows(r, c):
        around = -field[r][c]
        for near_r in range(max(r - 1, 0), min(r + 2, rows)):
            around += sum(field[near_r][max(c - 1, 0) : c + 2])
        return int(around == 3 or (around == 2 and field[r][c] == 1))

    for _ in range(days):
        field = [[grows(r, c) for c in range(columns)] for r in range(rows)]
    return field
```

## The end of a huge power
Level: intermediate
Function: power_rest(base_number: int, exponent: int, divisor: int) -> int

Return the remainder that is left when `base_number` to the power of `exponent` is divided by `divisor`. `base_number` and `exponent` are zero or more, and `divisor` is at least 1. Any number to the power of 0 is 1. The exponent can be a billion, so do not multiply that often, and do not use a built-in function for this.

Cases:
3, 4, 10 => 1
2, 10, 1000 => 24
5, 0, 7 => 1
9, 0, 1 => 0
0, 5, 3 => 0
10, 9, 6 => 4
7, 1000000000, 1000000 => 1
123456789, 987654321, 1000000007 => 652541198

Hint: If you know 3 to the power of 8, how many steps do you need for 3 to the power of 16?
Hint: You may take the remainder after every multiplication. Why does that not change the result?
Approach: Go through the binary digits of the exponent. Square the base for each digit, and multiply it into the result when the digit is 1. An exponent of a billion needs only about 30 rounds: time O(log exponent), memory O(1). Taking the remainder after each step keeps the numbers small. In other languages, two factors below the divisor can still overflow 32 bits, so use a 64-bit type. Start with 1 % divisor, or the case divisor 1 is wrong.

```python
def power_rest(base_number, exponent, divisor):
    result = 1 % divisor
    square = base_number % divisor
    while exponent:
        if exponent % 2:
            result = result * square % divisor
        square = square * square % divisor
        exponent //= 2
    return result
```

## The largest square lawn
Level: intermediate
Function: square_lawn(ground: string[]) -> int

In `ground`, `g` is grass and `s` is stone. All rows have the same length. Return the side length of the largest square that holds only grass, or 0 if there is no grass.

Cases:
["ggs", "ggg", "sgg"] => 2
["ss", "ss"] => 0
["g"] => 1
[] => 0
["ggggg"] => 1
["gggg", "gggg", "gsgg", "gggg"] => 2
["sggg", "gggg", "gggg", "ggsg"] => 3
["gggggggggggggg", "gggggggggggsgg", "gggggggggggggg", "gggggggggggggg", "ggggggsggggggg", "gggggggggggggg", "gggggggggggggs", "gsgggggggggggg", "gggggggggggggg", "ggggggggsggggg", "gggggggggggggg", "gggggggggggggg", "gggsgggggggggg", "gggggggggggggg"] => 6

Hint: For each cell, think of the largest square that has this cell as its bottom right corner.
Hint: Which three neighbours limit that square?
Approach: The largest square that ends in a grass cell has a side of 1 plus the smallest of the values above, on the left, and diagonally above left. If one of these is small, the square cannot be larger. Stone gives 0. Keep only the row before. Time O(cells), memory O(columns). Checking each possible square cell by cell takes far longer. If the area is asked, square the side at the end.

```python
def square_lawn(ground):
    best = 0
    above = []
    for row in ground:
        above = above or [0] * len(row)
        sides = []
        for c, cell in enumerate(row):
            if cell == "s":
                sides.append(0)
            elif c == 0:
                sides.append(1)
            else:
                sides.append(1 + min(above[c], above[c - 1], sides[c - 1]))
        best = max(best, *sides)
        above = sides
    return best
```

## Two tickets without a twin
Level: intermediate
Function: twinless_tickets(tickets: int[]) -> int[]

Every ticket number appears exactly twice, except two different numbers that appear once each. All numbers are zero or more. Return these two numbers, smaller one first. Try to use O(n) time and O(1) extra memory.

Cases:
[6, 2, 6, 9, 2, 4] => [4, 9]
[5, 0] => [0, 5]
[1, 1, 2, 3] => [2, 3]
[8, 7, 8, 1000000000] => [7, 1000000000]
[3, 1, 3, 1, 1024, 1025] => [1024, 1025]
[2147483647, 4, 5, 4] => [5, 2147483647]
[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39] => [0, 1]
[100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 115, 116, 117, 118, 119, 120, 121, 122, 123, 124, 125, 126, 127, 128, 129, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 115, 116, 117, 118, 119, 120, 121, 122, 123, 124, 125, 126, 127, 128, 129, 64, 96] => [64, 96]

Hint: XOR over everything leaves one number that mixes both answers.
Hint: Take one bit that is set in the mix. What does it say about the two numbers?
Approach: XOR of all numbers cancels the pairs and leaves a ^ b, which is not 0. Any bit that is 1 there differs between a and b. Split all numbers by this bit into two groups: each pair stays together in one group, and a and b end up in different ones. XOR within each group gives the two answers. Time O(n), memory O(1). The lowest set bit of m is m & -m. Counting in a map is simpler but needs O(n) memory.

```python
def twinless_tickets(tickets):
    mix = 0
    for ticket in tickets:
        mix ^= ticket
    bit = mix & -mix
    first = second = 0
    for ticket in tickets:
        if ticket & bit:
            first ^= ticket
        else:
            second ^= ticket
    return sorted((first, second))
```

## Harvest of any block
Level: intermediate
Function: block_totals(field: int[][], blocks: int[][]) -> int[]

`field[r][c]` is the harvest of one cell. A block is given as `top left bottom right`, four numbers for its first row, first column, last row and last column, all included and counted from 0. Return the total harvest of each block, in the order given. There can be very many blocks, so each one should take O(1) time. The field has at least one cell, and values can be negative.

Cases:
[[1, 2, 3], [4, 5, 6]], [[0, 1, 1, 2], [0, 0, 0, 0]] => [16, 1]
[[7]], [[0, 0, 0, 0]] => [7]
[[1, 1], [1, 1]], [] => []
[[2, -3, 4]], [[0, 0, 0, 2], [0, 1, 0, 1]] => [3, -3]
[[5], [6], [7]], [[1, 0, 2, 0], [0, 0, 2, 0]] => [13, 18]
[[1, 0, 2], [3, 4, 0], [0, 5, 6]], [[1, 1, 2, 2], [0, 0, 2, 2], [2, 0, 2, 1], [0, 2, 1, 2]] => [15, 21, 5, 2]
[[0, 4, 8, 12, 3, 7, 11, 2, 6, 10, 1, 5], [9, 0, 4, 8, 12, 3, 7, 11, 2, 6, 10, 1], [5, 9, 0, 4, 8, 12, 3, 7, 11, 2, 6, 10], [1, 5, 9, 0, 4, 8, 12, 3, 7, 11, 2, 6], [10, 1, 5, 9, 0, 4, 8, 12, 3, 7, 11, 2], [6, 10, 1, 5, 9, 0, 4, 8, 12, 3, 7, 11], [2, 6, 10, 1, 5, 9, 0, 4, 8, 12, 3, 7], [11, 2, 6, 10, 1, 5, 9, 0, 4, 8, 12, 3], [7, 11, 2, 6, 10, 1, 5, 9, 0, 4, 8, 12], [3, 7, 11, 2, 6, 10, 1, 5, 9, 0, 4, 8], [12, 3, 7, 11, 2, 6, 10, 1, 5, 9, 0, 4], [8, 12, 3, 7, 11, 2, 6, 10, 1, 5, 9, 0]], [[0, 0, 11, 11], [0, 1, 11, 10], [0, 2, 11, 9], [0, 3, 11, 8], [0, 4, 11, 7], [1, 0, 10, 11], [1, 1, 10, 10], [1, 2, 10, 9], [1, 3, 10, 8], [1, 4, 10, 7], [2, 0, 9, 11], [2, 1, 9, 10], [2, 2, 9, 9], [2, 3, 9, 8], [2, 4, 9, 7]] => [858, 715, 572, 429, 286, 715, 585, 468, 351, 234, 572, 468, 364, 273, 182]

Hint: You know running totals for a list. What would a running total of a field cover?
Hint: Add and subtract blocks that all start at the top left corner. Which part is removed twice?
Approach: Let totals[r][c] be the sum of the first r rows in the first c columns. A block is the big corner block, minus the part above, minus the part on the left, plus the corner that was removed twice. Building takes O(cells), each question O(1), and the memory is O(cells). An extra row and column of zeros saves all special cases at the border.

```python
def block_totals(field, blocks):
    columns = len(field[0])
    totals = [[0] * (columns + 1)]
    for row in field:
        line, running = [0], 0
        for c, amount in enumerate(row):
            running += amount
            line.append(totals[-1][c + 1] + running)
        totals.append(line)
    return [
        totals[bottom + 1][right + 1]
        - totals[top][right + 1]
        - totals[bottom + 1][left]
        + totals[top][left]
        for top, left, bottom, right in blocks
    ]
```

## The hungry worm
Level: intermediate
Function: worm_game(rows: int, columns: int, apples: int[][], moves: string) -> int[]

A worm of length 1 starts in the top left cell `0 0` of a board. Each letter in `moves` moves its head by one cell: `U` up, `D` down, `L` left, `R` right, and the body follows. Only one apple is on the board at a time, a pair of row and column, and the next one appears once it is eaten. When the head moves onto the apple, the worm gets 1 longer and its tail stays where it is. The game ends when the head leaves the board or hits the body. The cell that the tail leaves in the same move is free. Return the number of apples eaten after each move, and -1 for the move that ends the game, after which nothing follows.

Cases:
2, 3, [[0, 2], [1, 2]], "RRDL" => [0, 1, 2, 2]
2, 2, [], "RR" => [0, -1]
1, 1, [], "U" => [-1]
2, 2, [[0, 1], [1, 1], [1, 0]], "RDLUR" => [1, 2, 3, 3, 3]
3, 3, [[0, 1], [0, 2], [1, 2], [1, 1]], "RRDLU" => [1, 2, 3, 4, -1]
3, 3, [[0, 1]], "RL" => [1, 1]
3, 4, [[0, 1], [0, 2]], "RRLD" => [1, 2, -1]
4, 6, [[0, 3], [2, 3], [2, 0], [3, 3], [1, 1]], "RRRDDLLLDRRRUUULLLDDDR" => [0, 0, 1, 1, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4]

Hint: Which changes happen at the two ends of the worm in one move? The middle stays the same.
Hint: You need a quick answer to the question whether a cell belongs to the body.
Approach: Keep the body in a double-ended queue from tail to head, and the same cells in a set. For each move, find the new head cell. If there is no apple, remove the tail first, so that its cell is free. Then test for the border and the body, and add the new head to both. Each move costs O(1), and the memory is O(length). Removing the tail after the test is the usual mistake, because the worm may follow its own tail.

```python
from collections import deque


def worm_game(rows, columns, apples, moves):
    steps = {"U": (-1, 0), "D": (1, 0), "L": (0, -1), "R": (0, 1)}
    body = deque([(0, 0)])
    covered = {(0, 0)}
    eaten = 0
    scores = []
    for move in moves:
        down, right = steps[move]
        head = (body[-1][0] + down, body[-1][1] + right)
        if eaten < len(apples) and head == tuple(apples[eaten]):
            eaten += 1
        else:
            covered.remove(body.popleft())
        if head in covered or not (0 <= head[0] < rows and 0 <= head[1] < columns):
            scores.append(-1)
            break
        body.append(head)
        covered.add(head)
        scores.append(eaten)
    return scores
```

## The largest free field
Level: advanced
Function: largest_field(ground: string[]) -> int

In `ground`, `.` is a free cell and `#` is a rock. All rows have the same length. Return the number of cells in the largest rectangle that holds only free cells, or 0 if there is none.

Cases:
["..#", "...", "#.."] => 4
["##", "##"] => 0
[] => 0
["."] => 1
["....#..."] => 4
["#..#.", ".....", "#.###", "#.#.."] => 5
["............", "............", "............", "............", "............", ".....#......", "............", "............", "............"] => 60
["........#.......", "................", "................", "..........#.....", ".#..............", "................", "............#...", "...#............", "................", "..............#.", ".....#..........", "................", "................", ".......#........"] => 54

Hint: Stand on one row and look up. How high is the free column above each cell?
Hint: Those heights are a row of bars, and you know how to find the largest rectangle under bars.
Approach: For each row, update the number of free cells that end there in each column, with 0 for a rock. The best rectangle with its lower edge on this row is the largest one under these bars. A stack with rising heights finds it in one pass. Time O(rows * columns), memory O(columns). Testing all rectangles by their corners takes at least O(rows^2 * columns^2). Do not mix this up with the largest square, which has a simpler rule.

```python
def largest_field(ground):
    if not ground:
        return 0
    heights = [0] * (len(ground[0]) + 1)
    best = 0
    for row in ground:
        for c, cell in enumerate(row):
            heights[c] = heights[c] + 1 if cell == "." else 0
        rising = [-1]
        for c, height in enumerate(heights):
            while rising[-1] >= 0 and heights[rising[-1]] >= height:
                top = heights[rising.pop()]
                best = max(best, top * (c - rising[-1] - 1))
            rising.append(c)
    return best
```

## The pair that differs the most
Level: advanced
Function: strongest_mix(signals: int[]) -> int

All numbers in `signals` are zero or more. Choose two numbers at different positions and combine them with XOR, which sets each bit that is different in the two numbers. Return the largest result you can get, or 0 if there are fewer than two numbers. Aim for better than O(n^2).

Cases:
[3, 8, 5] => 13
[6, 6] => 0
[] => 0
[9] => 0
[0, 2147483647] => 2147483647
[1, 2, 4, 7] => 6
[12, 5, 30, 18, 9, 27] => 30
[13, 7932, 31689, 71284, 126717, 197988, 285097, 388044, 506829, 641452, 791913, 958212, 140346, 338321, 552134, 781785, 27271, 288598, 565763, 858766, 167604, 492283, 832800, 189152, 561345, 949376, 353242, 772949, 208491, 659874, 127092, 610151, 109045, 623780, 154350, 700761, 263007, 841094, 435016, 44776, 670377, 311813, 969090, 642202, 331152, 35940, 756569, 493033, 245335, 13475, 797456, 597272, 412926, 244418, 91748, 954919, 833925, 728769, 639451, 565971] => 1047533

Hint: Which bit of the result matters most?
Hint: For one number, you would like a partner with the opposite bit at each place. What helps you find it quickly?
Approach: Store the binary digits of all numbers in a trie, highest bit first. For each number, walk down and take the link with the opposite bit if it exists, otherwise the other one. A higher bit is worth more than all lower ones together, so this greedy walk finds the best partner. With 31 bits, the time is O(31 * n) and the memory the same. A set of number starts, built bit by bit, does the same without a trie.

```python
def strongest_mix(signals):
    root = {}
    for signal in signals:
        node = root
        for place in range(30, -1, -1):
            node = node.setdefault(signal >> place & 1, {})
    best = 0
    for signal in signals:
        node = root
        mix = 0
        for place in range(30, -1, -1):
            bit = signal >> place & 1
            if 1 - bit in node:
                mix |= 1 << place
                node = node[1 - bit]
            else:
                node = node[bit]
        best = max(best, mix)
    return best
```

## Jump straight to order number k
Level: advanced
Function: order_number(size: int, k: int) -> int[]

Write down all orders of the numbers from 1 to `size`, sorted by the first number, then the second, and so on. Return order number `k`, counted from 1. `size` is from 1 to 12, and `k` is always valid. There can be hundreds of millions of orders, so do not build the ones before it.

Cases:
3, 4 => [2, 3, 1]
2, 1 => [1, 2]
4, 24 => [4, 3, 2, 1]
4, 7 => [2, 1, 3, 4]
5, 60 => [3, 2, 5, 4, 1]
9, 200000 => [5, 9, 6, 7, 4, 2, 1, 8, 3]
12, 479001600 => [12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]
12, 239500801 => [7, 1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12]

Hint: How many orders start with 1? And how many start with 2?
Hint: From k, you can work out the first number directly. What is left for the others?
Approach: With n numbers left, each choice of the next number heads a block of (n - 1)! orders. Dividing k - 1 by the block size gives the place of the next number among the ones that are left, and the remainder is the position inside that block. Repeat until all are used. Time O(size^2), because removing from a list shifts the rest. Work with k - 1, not k, or the last order of each block is wrong.

```python
from math import factorial


def order_number(size, k):
    left = list(range(1, size + 1))
    order = []
    rest = k - 1
    while left:
        place, rest = divmod(rest, factorial(len(left) - 1))
        order.append(left.pop(place))
    return order
```
