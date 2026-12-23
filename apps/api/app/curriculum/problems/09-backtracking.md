---
title: Recursion and backtracking
summary: Build answers step by step, and undo a step that leads nowhere.
---

## All subsets
Level: intermediate
Function: all_subsets(numbers: int[]) -> int[][]

`numbers` is sorted and has no repeats. Return every subset, including the empty one. Keep the numbers in order inside each subset, and list a subset before the longer ones that start with it. The first example shows the order.

Cases:
[1, 2, 3] => [[], [1], [1, 2], [1, 2, 3], [1, 3], [2], [2, 3], [3]]
[] => [[]]
[5] => [[], [5]]
[1, 4] => [[], [1], [1, 4], [4]]

Hint: At each point, choose which later number to add next.
Approach: Add the current subset to the answer, then try each later number: add it, go deeper, and take it out again. There are 2^n subsets, so the time is O(n * 2^n).

```python
def all_subsets(numbers):
    found = []

    def extend(start, chosen):
        found.append(chosen[:])
        for i in range(start, len(numbers)):
            chosen.append(numbers[i])
            extend(i + 1, chosen)
            chosen.pop()

    extend(0, [])
    return found
```

## All orders
Level: intermediate
Function: all_orders(numbers: int[]) -> int[][]

`numbers` is sorted and has no repeats. Return every possible order of the numbers, sorted from small to large.

Cases:
[1, 2, 3] => [[1, 2, 3], [1, 3, 2], [2, 1, 3], [2, 3, 1], [3, 1, 2], [3, 2, 1]]
[7] => [[7]]
[0, 1] => [[0, 1], [1, 0]]

Hint: Fill one position at a time with any number that is still free.
Approach: Mark numbers as used while you build an order, and free them again when you go back. There are n! orders, so the time is O(n * n!).

```python
def all_orders(numbers):
    found = []

    def extend(chosen):
        if len(chosen) == len(numbers):
            found.append(chosen[:])
        for number in numbers:
            if number not in chosen:
                chosen.append(number)
                extend(chosen)
                chosen.pop()

    extend([])
    return found
```

## Valid brackets of a length
Level: intermediate
Function: make_brackets(pairs: int) -> string[]

Return every valid text made of `pairs` pairs of round brackets, sorted so that `(` comes before `)`.

Cases:
3 => ["((()))", "(()())", "(())()", "()(())", "()()()"]
1 => ["()"]
2 => ["(())", "()()"]

Hint: When may you add an opening bracket? When a closing one?
Approach: Add an opening bracket while some are left, and a closing one only when it has an open partner. This never builds an invalid text, so nothing has to be thrown away.

```python
def make_brackets(pairs):
    found = []

    def extend(text, opened, closed):
        if closed == pairs:
            found.append(text)
        if opened < pairs:
            extend(text + "(", opened + 1, closed)
        if closed < opened:
            extend(text + ")", opened, closed + 1)

    extend("", 0, 0)
    return found
```

## Find a word in a grid
Level: advanced
Function: word_in_grid(grid: string[], word: string) -> bool

Each string in `grid` is one row of letters. Return true if `word` can be read by moving up, down, left or right from letter to letter, without using a cell twice.

Cases:
["ABCE", "SFCS", "ADEE"], "ABCCED" => true
["ABCE", "SFCS", "ADEE"], "SEE" => true
["ABCE", "SFCS", "ADEE"], "ABCB" => false
["A"], "A" => true
["AA", "AA"], "AAAAA" => false

Hint: Try every cell as the start, and stop as soon as a letter does not match.
Hint: Mark a cell as used, and free it when you go back.
Approach: Depth-first search from each cell, with the used cells marked on the way down and freed on the way back. Time O(cells * 3^length) at worst, because you never go straight back.

```python
def word_in_grid(grid, word):
    used = set()

    def match(row, column, index):
        if index == len(word):
            return True
        if not (0 <= row < len(grid) and 0 <= column < len(grid[0])):
            return False
        if (row, column) in used or grid[row][column] != word[index]:
            return False
        used.add((row, column))
        steps = ((1, 0), (-1, 0), (0, 1), (0, -1))
        found = any(match(row + down, column + right, index + 1) for down, right in steps)
        used.remove((row, column))
        return found

    return any(match(r, c, 0) for r in range(len(grid)) for c in range(len(grid[0])))
```

## Place the queens
Level: advanced
Function: queen_boards(size: int) -> int

Place `size` queens on a board of `size` by `size` cells so that no two share a row, a column or a diagonal. Return how many different boards there are.

Cases:
4 => 2
1 => 1
2 => 0
3 => 0
6 => 4
8 => 92

Hint: Each row gets exactly one queen, so decide row by row.
Hint: On one diagonal, row minus column stays the same. On the other, row plus column does.
Approach: Go row by row and remember the used columns and both kinds of diagonals in sets, so each check takes O(1). Undo the choice when you go back.

```python
def queen_boards(size):
    columns, down, up = set(), set(), set()

    def place(row):
        if row == size:
            return 1
        boards = 0
        for column in range(size):
            if column in columns or row - column in down or row + column in up:
                continue
            columns.add(column)
            down.add(row - column)
            up.add(row + column)
            boards += place(row + 1)
            columns.remove(column)
            down.remove(row - column)
            up.remove(row + column)
        return boards

    return place(0)
```
