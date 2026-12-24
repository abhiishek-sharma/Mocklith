---
title: Recursion and backtracking
summary: Build answers step by step, and undo a step that leads nowhere.
---

## Move the tower of plates
Level: basic
Function: move_plates(plates: int) -> int[][]

A tower of `plates` plates stands on table 1, with the largest at the bottom and each plate smaller than the one below it. Move the tower to table 3. You move one plate at a time, always the top one, and never put a plate on a smaller one. Table 2 can be used in between. Return the shortest list of moves, each as a pair of the table you take from and the table you put on.

Cases:
2 => [[1, 2], [1, 3], [2, 3]]
1 => [[1, 3]]
0 => []
3 => [[1, 3], [1, 2], [3, 2], [1, 3], [2, 1], [2, 3], [1, 3]]
4 => [[1, 2], [1, 3], [2, 3], [1, 2], [3, 1], [3, 2], [1, 2], [1, 3], [2, 3], [2, 1], [3, 1], [2, 3], [1, 2], [1, 3], [2, 3]]
6 => [[1, 2], [1, 3], [2, 3], [1, 2], [3, 1], [3, 2], [1, 2], [1, 3], [2, 3], [2, 1], [3, 1], [2, 3], [1, 2], [1, 3], [2, 3], [1, 2], [3, 1], [3, 2], [1, 2], [3, 1], [2, 3], [2, 1], [3, 1], [3, 2], [1, 2], [1, 3], [2, 3], [1, 2], [3, 1], [3, 2], [1, 2], [1, 3], [2, 3], [2, 1], [3, 1], [2, 3], [1, 2], [1, 3], [2, 3], [2, 1], [3, 1], [3, 2], [1, 2], [3, 1], [2, 3], [2, 1], [3, 1], [2, 3], [1, 2], [1, 3], [2, 3], [1, 2], [3, 1], [3, 2], [1, 2], [1, 3], [2, 3], [2, 1], [3, 1], [2, 3], [1, 2], [1, 3], [2, 3]]

Hint: The largest plate must move once. Where are all the others at that moment?
Hint: If you can move a tower of n - 1 plates, how do you move one of n plates?
Approach: Move the n - 1 upper plates to the spare table, move the largest plate, then move the n - 1 plates on top of it. The function calls itself twice with a smaller tower and other tables. That gives 2^n - 1 moves, and no way is shorter, because the largest plate can only move when all others stand on one table. The depth of the calls is n.

```python
def move_plates(plates):
    moves = []

    def move(count, source, goal, spare):
        if count == 0:
            return
        move(count - 1, source, spare, goal)
        moves.append([source, goal])
        move(count - 1, spare, goal, source)

    move(plates, 1, 3, 2)
    return moves
```

## All codes of a lock with letter dials
Level: basic
Function: dial_codes(dials: string[]) -> string[]

Each text in `dials` holds the different letters of one dial. A code takes one letter from each dial, in the order of the dials. Return all codes. The last dial changes fastest, and each dial goes through its letters in the given order. There is at least one dial, and no dial is empty.

Cases:
["ab", "xy"] => ["ax", "ay", "bx", "by"]
["k", "no"] => ["kn", "ko"]
["cba"] => ["c", "b", "a"]
["a", "b", "c"] => ["abc"]
["zy", "y", "zy"] => ["zyz", "zyy", "yyz", "yyy"]
["abc", "de", "fgh"] => ["adf", "adg", "adh", "aef", "aeg", "aeh", "bdf", "bdg", "bdh", "bef", "beg", "beh", "cdf", "cdg", "cdh", "cef", "ceg", "ceh"]
["ab", "ab", "ab", "ab", "ab", "ab"] => ["aaaaaa", "aaaaab", "aaaaba", "aaaabb", "aaabaa", "aaabab", "aaabba", "aaabbb", "aabaaa", "aabaab", "aababa", "aababb", "aabbaa", "aabbab", "aabbba", "aabbbb", "abaaaa", "abaaab", "abaaba", "abaabb", "ababaa", "ababab", "ababba", "ababbb", "abbaaa", "abbaab", "abbaba", "abbabb", "abbbaa", "abbbab", "abbbba", "abbbbb", "baaaaa", "baaaab", "baaaba", "baaabb", "baabaa", "baabab", "baabba", "baabbb", "babaaa", "babaab", "bababa", "bababb", "babbaa", "babbab", "babbba", "babbbb", "bbaaaa", "bbaaab", "bbaaba", "bbaabb", "bbabaa", "bbabab", "bbabba", "bbabbb", "bbbaaa", "bbbaab", "bbbaba", "bbbabb", "bbbbaa", "bbbbab", "bbbbba", "bbbbbb"]

Hint: If you had all codes for the dials after the first one, what would be left to do?
Approach: Choose a letter for the first dial, then build all codes of the remaining dials behind it. When every dial has a letter, the code is complete. Trying the letters in the given order gives the wanted order without sorting. With k dials of m letters there are m^k codes, so no method can be faster than O(k * m^k).

```python
def dial_codes(dials):
    codes = []

    def extend(code):
        if len(code) == len(dials):
            codes.append(code)
            return
        for letter in dials[len(code)]:
            extend(code + letter)

    extend("")
    return codes
```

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

## Every team of a given size
Level: intermediate
Function: all_teams(players: int, size: int) -> int[][]

The players are numbered from 1 to `players`. Return every team of exactly `size` players. Write each team from small to large, and order the teams by their first player, then the second, and so on. `size` is at least 1 and can be larger than `players`.

Cases:
3, 2 => [[1, 2], [1, 3], [2, 3]]
2, 1 => [[1], [2]]
1, 1 => [[1]]
2, 3 => []
5, 5 => [[1, 2, 3, 4, 5]]
5, 3 => [[1, 2, 3], [1, 2, 4], [1, 2, 5], [1, 3, 4], [1, 3, 5], [1, 4, 5], [2, 3, 4], [2, 3, 5], [2, 4, 5], [3, 4, 5]]
16, 15 => [[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 16], [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 15, 16], [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 15, 16], [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 14, 15, 16], [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 13, 14, 15, 16], [1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 12, 13, 14, 15, 16], [1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15, 16], [1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15, 16], [1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14, 15, 16], [1, 2, 3, 4, 5, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16], [1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16], [1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16], [1, 2, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16], [1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16], [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]]

Hint: After you choose a player, only players with larger numbers can follow.
Hint: How many players must still be left for a team to become complete?
Approach: Add players in rising order, so each team is built only once. Stop early when the players that are left cannot fill the team: with r places open, the next number may be at most players - r + 1. This cut matters a lot when the size is close to the number of players. The time is proportional to the size of the answer.

```python
def all_teams(players, size):
    teams = []

    def extend(first, team):
        if len(team) == size:
            teams.append(team[:])
            return
        open_places = size - len(team)
        for player in range(first, players - open_places + 2):
            team.append(player)
            extend(player + 1, team)
            team.pop()

    extend(1, [])
    return teams
```

## Hit the total with darts
Level: intermediate
Function: dart_totals(fields: int[], total: int) -> int[][]

`fields` holds the different points on a dart board, sorted from small to large and all above 0. You may hit the same field as often as you like. Return every group of hits that adds up to exactly `total`. Write each group from small to large, and order the groups by their first number, then the second, and so on. The order of throws does not matter. `total` is at least 1.

Cases:
[2, 4, 7], 8 => [[2, 2, 2, 2], [2, 2, 4], [4, 4]]
[4, 6], 5 => []
[1], 4 => [[1, 1, 1, 1]]
[3, 7], 7 => [[7]]
[5], 5 => [[5]]
[2, 4, 6, 8], 10 => [[2, 2, 2, 2, 2], [2, 2, 2, 4], [2, 2, 6], [2, 4, 4], [2, 8], [4, 6]]
[5, 10, 25], 50 => [[5, 5, 5, 5, 5, 5, 5, 5, 5, 5], [5, 5, 5, 5, 5, 5, 5, 5, 10], [5, 5, 5, 5, 5, 5, 10, 10], [5, 5, 5, 5, 5, 25], [5, 5, 5, 5, 10, 10, 10], [5, 5, 5, 10, 25], [5, 5, 10, 10, 10, 10], [5, 10, 10, 25], [10, 10, 10, 10, 10], [25, 25]]
[7, 11, 13], 45 => [[7, 7, 7, 11, 13]]

Hint: After a hit on a field, which fields may follow so that no group appears twice?
Hint: The fields are sorted. When can you stop trying larger ones?
Approach: Choose hits in rising order, where the same field may follow itself. This gives every group exactly once. Stop the loop as soon as a field is larger than what is still missing, because all later fields are larger too. The number of steps depends on the answer and can grow very fast, so the early stop is important. If only the number of groups is asked, dynamic programming is much faster.

```python
def dart_totals(fields, total):
    groups = []

    def extend(first, missing, hits):
        if missing == 0:
            groups.append(hits[:])
            return
        for i in range(first, len(fields)):
            if fields[i] > missing:
                break
            hits.append(fields[i])
            extend(i, missing - fields[i], hits)
            hits.pop()

    extend(0, total, [])
    return groups
```

## Spend the vouchers exactly
Level: intermediate
Function: voucher_groups(vouchers: int[], price: int) -> int[][]

Each number in `vouchers` is the value of one voucher, above 0, and each voucher can be used once. Several vouchers can have the same value. Return every different group of values that adds up to exactly `price`. Write each group from small to large, order the groups by their first number, then the second, and so on, and do not repeat a group. `price` is at least 1.

Cases:
[4, 2, 2, 6], 8 => [[2, 2, 4], [2, 6]]
[5, 5], 5 => [[5]]
[], 3 => []
[1, 2], 9 => []
[3, 1, 3, 5, 1, 1], 8 => [[1, 1, 1, 5], [1, 1, 3, 3], [3, 5]]
[2, 2, 2, 2], 6 => [[2, 2, 2]]
[9, 1, 3, 7, 6, 1, 4], 10 => [[1, 3, 6], [1, 9], [3, 7], [4, 6]]
[1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], 12 => [[1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]]

Hint: Sort the vouchers. When does a voucher start the same groups as the one before it?
Approach: Sort, then choose vouchers from left to right, each at most once. At one level of the search, skip a voucher that equals the one just tried there, because it would start the same groups. Using the equal one a level deeper is still allowed, which gives groups such as 2 2 4. Stop when a value is larger than the missing amount. Without the skip, 25 equal vouchers would create millions of copies. Worst case O(2^n).

```python
def voucher_groups(vouchers, price):
    vouchers.sort()
    groups = []

    def extend(first, missing, chosen):
        if missing == 0:
            groups.append(chosen[:])
            return
        for i in range(first, len(vouchers)):
            if vouchers[i] > missing:
                break
            if i > first and vouchers[i] == vouchers[i - 1]:
                continue
            chosen.append(vouchers[i])
            extend(i + 1, missing - vouchers[i], chosen)
            chosen.pop()

    extend(0, price, [])
    return groups
```

## Different rows of beads
Level: intermediate
Function: bead_rows(beads: string) -> string[]

Each letter in `beads` is one bead, and beads with the same letter look the same. Return every different row that uses all the beads, sorted by the alphabet. `beads` holds at least one lowercase letter.

Cases:
"bab" => ["abb", "bab", "bba"]
"ox" => ["ox", "xo"]
"c" => ["c"]
"zzzz" => ["zzzz"]
"abc" => ["abc", "acb", "bac", "bca", "cab", "cba"]
"aabb" => ["aabb", "abab", "abba", "baab", "baba", "bbaa"]
"aaaab" => ["aaaab", "aaaba", "aabaa", "abaaa", "baaaa"]
"aaaaaaaaaaaaaaaz" => ["aaaaaaaaaaaaaaaz", "aaaaaaaaaaaaaaza", "aaaaaaaaaaaaazaa", "aaaaaaaaaaaazaaa", "aaaaaaaaaaazaaaa", "aaaaaaaaaazaaaaa", "aaaaaaaaazaaaaaa", "aaaaaaaazaaaaaaa", "aaaaaaazaaaaaaaa", "aaaaaazaaaaaaaaa", "aaaaazaaaaaaaaaa", "aaaazaaaaaaaaaaa", "aaazaaaaaaaaaaaa", "aazaaaaaaaaaaaaa", "azaaaaaaaaaaaaaa", "zaaaaaaaaaaaaaaa"]

Hint: Instead of asking which bead comes next, ask which letter comes next.
Approach: Count the beads of each letter. For each place, try each letter that still has beads, in the order of the alphabet, lower its count, fill the next place, and raise the count again. Two equal beads can never be swapped, so no row appears twice. The time is proportional to the size of the answer. Building all n! orders and removing repeats is hopeless for many equal beads.

```python
def bead_rows(beads):
    left = {letter: beads.count(letter) for letter in sorted(set(beads))}
    rows = []

    def extend(row):
        if len(row) == len(beads):
            rows.append(row)
            return
        for letter in left:
            if left[letter]:
                left[letter] -= 1
                extend(row + letter)
                left[letter] += 1

    extend("")
    return rows
```

## Cut into mirrored pieces
Level: intermediate
Function: mirrored_cuts(text: string) -> string[]

Cut `text` into pieces so that every piece reads the same in both directions. Return all ways to do it, each written as its pieces with `|` between them. List the ways with a shorter first piece first. If the first pieces are equal, compare the second pieces in the same way, and so on. `text` holds at least one lowercase letter.

Cases:
"noon" => ["n|o|o|n", "n|oo|n", "noon"]
"ab" => ["a|b"]
"q" => ["q"]
"eee" => ["e|e|e", "e|ee", "ee|e", "eee"]
"abacab" => ["a|b|a|c|a|b", "a|b|aca|b", "a|bacab", "aba|c|a|b"]
"abcde" => ["a|b|c|d|e"]
"aabb" => ["a|a|b|b", "a|a|bb", "aa|b|b", "aa|bb"]
"aaaaaa" => ["a|a|a|a|a|a", "a|a|a|a|aa", "a|a|a|aa|a", "a|a|a|aaa", "a|a|aa|a|a", "a|a|aa|aa", "a|a|aaa|a", "a|a|aaaa", "a|aa|a|a|a", "a|aa|a|aa", "a|aa|aa|a", "a|aa|aaa", "a|aaa|a|a", "a|aaa|aa", "a|aaaa|a", "a|aaaaa", "aa|a|a|a|a", "aa|a|a|aa", "aa|a|aa|a", "aa|a|aaa", "aa|aa|a|a", "aa|aa|aa", "aa|aaa|a", "aa|aaaa", "aaa|a|a|a", "aaa|a|aa", "aaa|aa|a", "aaa|aaa", "aaaa|a|a", "aaaa|aa", "aaaaa|a", "aaaaaa"]

Hint: Choose the first piece. What is left is the same problem with a shorter text.
Approach: At each position, try every end for the next piece, from near to far. Go on only if the piece is mirrored, and note the way when the text is used up. Because short pieces are tried first, the ways come out in the wanted order. A text of n equal letters has 2^(n - 1) ways, so the worst case is O(n * 2^n). A table of all mirrored parts saves repeated checks on long texts.

```python
def mirrored_cuts(text):
    ways = []

    def extend(start, pieces):
        if start == len(text):
            ways.append("|".join(pieces))
            return
        for stop in range(start + 1, len(text) + 1):
            piece = text[start:stop]
            if piece == piece[::-1]:
                extend(stop, [*pieces, piece])

    extend(0, [])
    return ways
```

## Put the dots back into an address
Level: intermediate
Function: restore_address(digits: string) -> string[]

A network address has four numbers from 0 to 255 with dots between them, and no number has an extra 0 in front, so `0` is fine but `01` is not. Somebody deleted the dots. Return every address that can be made from `digits` by adding three dots, sorted so that a shorter first number comes first, then a shorter second number, and so on.

Cases:
"10203" => ["1.0.20.3", "10.2.0.3"]
"9876" => ["9.8.7.6"]
"000" => []
"255255255255" => ["255.255.255.255"]
"256256256256" => []
"19216811" => ["1.92.168.11", "19.2.168.11", "19.21.68.11", "19.216.8.11", "19.216.81.1", "192.1.68.11", "192.16.8.11", "192.16.81.1", "192.168.1.1"]
"200100" => ["2.0.0.100", "20.0.10.0", "200.1.0.0"]
"11111111111111111111" => []

Hint: Each number has one, two or three digits. How many ways are there at most?
Approach: Choose the length of the first number, check it, and go on with the rest. A number is valid if it has one digit, or does not start with 0 and is at most 255. After four numbers, all digits must be used. There are at most 3^3 ways to place the dots, so the time is constant. Stop at once when too many or too few digits are left.

```python
def restore_address(digits):
    addresses = []

    def extend(start, parts):
        open_parts = 4 - len(parts)
        if not open_parts <= len(digits) - start <= 3 * open_parts:
            return
        if not open_parts:
            addresses.append(".".join(parts))
            return
        for size in range(1, min(3, len(digits) - start) + 1):
            part = digits[start : start + size]
            if size == 1 or (part[0] != "0" and int(part) <= 255):
                extend(start + size, [*parts, part])

    extend(0, [])
    return addresses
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

## Finish the number puzzle
Level: advanced
Function: finish_puzzle(board: string[]) -> string[]

`board` has 9 rows of 9 characters: the digits 1 to 9 and `.` for an empty cell. Fill every empty cell so that each row, each column and each of the nine 3 by 3 blocks holds every digit from 1 to 9 exactly once. The blocks start at the top left corner and do not overlap. Return the full board. Every given board has exactly one solution.

Cases:
["4.8.19...", "3258.7.16", ".9...2.4.", "2.137869.", "9....5873", "7834.6521", "64795138.", ".1..8.467", "8..7...5."] => ["478619235", "325847916", "196532748", "251378694", "964125873", "783496521", "647951382", "519283467", "832764159"]
[".6.37....", "...9..35.", "75.42.961", "4786.25..", "9..5....4", "3..847...", "837.....5", ".4.15..38", "5.1.8..46"] => ["169375482", "284916357", "753428961", "478692513", "926531874", "315847629", "837264195", "642159738", "591783246"]
["..6..1...", "175.3.426", "..346.7..", "....29.41", "9..51....", "4.....6..", ".....5...", "32..4..5.", ".872..16."] => ["246751983", "175938426", "893462715", "738629541", "962514378", "451387692", "614875239", "329146857", "587293164"]
["...93....", "...5.8.4.", ".39.1..8.", "5.1..93..", ".4...2..8", "..3.8...4", "6........", ".5.89..3.", ".24..1..."] => ["865934271", "712568943", "439217586", "581649327", "946372158", "273185694", "698423715", "157896432", "324751869"]
["....97.2.", ".........", "8.45.1...", "....86...", "...97....", ".483..7.5", "98.......", "3..8..21.", "....5...9"] => ["153697428", "769248351", "824531967", "597486132", "231975846", "648312795", "986124573", "375869214", "412753689"]
["24..6.9..", "97.2.4...", "..6.5....", ".9..7.3..", "..7.48...", ".8.6.....", ".3......5", "...7.3.8.", "46..9...3"] => ["243861957", "975234861", "816957234", "691572348", "527348619", "384619572", "732486195", "159723486", "468195723"]

Hint: Give each row, column and block its own list of used digits, so a check takes one step.
Hint: Which empty cell should you fill first to keep the number of tries small?
Approach: Backtracking: put a digit that is still allowed into an empty cell, solve the rest, and take the digit back if that fails. Sets for rows, columns and blocks make each check O(1). Always choose the empty cell with the fewest allowed digits. A cell with one choice costs nothing, and a cell with none shows a dead end at once. This order cuts down the number of tries sharply.

```python
def finish_puzzle(board):
    cells = [list(row) for row in board]
    used = [set() for _ in range(27)]
    empty = set()

    def groups(row, column):
        return used[row], used[9 + column], used[18 + row // 3 * 3 + column // 3]

    for row in range(9):
        for column in range(9):
            if cells[row][column] == ".":
                empty.add((row, column))
            else:
                for group in groups(row, column):
                    group.add(cells[row][column])

    def allowed(cell):
        taken = set().union(*groups(*cell))
        return [digit for digit in "123456789" if digit not in taken]

    def solve():
        if not empty:
            return True
        cell = min(empty, key=lambda place: len(allowed(place)))
        row, column = cell
        empty.remove(cell)
        for digit in allowed(cell):
            cells[row][column] = digit
            for group in groups(row, column):
                group.add(digit)
            if solve():
                return True
            for group in groups(row, column):
                group.remove(digit)
        empty.add(cell)
        return False

    solve()
    return ["".join(row) for row in cells]
```

## Signs between the digits
Level: advanced
Function: sign_choices(digits: string, target: int) -> int

Between any two neighbours in `digits` you may write `+`, `-`, `*` or nothing. With nothing, the digits form a longer number. A number with more than one digit must not start with 0. As usual, `*` comes before `+` and `-`. Return how many ways give exactly `target`. `digits` has at least one digit, and no sign can stand in front of the first number.

Cases:
"234", 14 => 1
"222", 6 => 3
"7", 7 => 1
"204", 2 => 2
"000", 0 => 9
"30303", 0 => 29
"12345678", 100 => 23
"99999999", 9 => 4

Hint: Choose the next number, then the sign in front of it.
Hint: For a product you must undo the last addition. What do you have to remember for that?
Approach: Build the formula from left to right and keep two values: the total so far and the last term in it. Plus and minus start a new term. Times takes the last term out of the total and adds the last term times the new number instead. This gives the right order of operations without reading the formula again. With n digits there are up to 4^(n - 1) ways. A 0 may stand alone but must not be extended.

```python
def sign_choices(digits, target):
    def count(start, total, last):
        if start == len(digits):
            return total == target
        ways = number = 0
        for stop in range(start, len(digits)):
            number = number * 10 + int(digits[stop])
            if start == 0:
                ways += count(stop + 1, number, number)
            else:
                ways += count(stop + 1, total + number, number)
                ways += count(stop + 1, total - number, -number)
                ways += count(stop + 1, total - last + last * number, last * number)
            if digits[start] == "0":
                break
        return ways

    return count(0, 0, 0)
```

## Fair shares for everyone
Level: advanced
Function: fair_shares(gifts: int[], people: int) -> bool

Each number in `gifts` is the value of one gift, above 0. Return true if all gifts can be given to `people` people so that everyone gets the same total value. Every gift must be given, no gift can be split, and everyone gets at least one gift. `people` is at least 1.

Cases:
[4, 3, 2, 3, 5, 1], 3 => true
[2, 2, 5], 3 => false
[1, 1], 3 => false
[], 2 => false
[10, 10, 10, 7, 7, 7, 6, 6, 6, 3, 3, 3], 3 => true
[9, 9, 8, 5, 5, 4], 4 => false
[7, 6, 6, 5, 5, 5, 4, 4, 3, 3, 2, 2, 2, 1, 1], 4 => true
[20, 18, 17, 15, 15, 14, 13, 12, 11, 9, 8, 7, 6, 5, 5, 5], 5 => true

Hint: What must each person get? When is that impossible at once?
Hint: Try the most valuable gifts first. Two people with equal totals are the same choice.
Approach: Each share must be the total divided by the number of people, so a remainder or a gift larger than the share ends the search at once. Then give the gifts away one after the other, the largest first, to anyone who still has room, and take a gift back if the rest fails. If two people have the same total, try only one of them. The worst case is people^n, but these cuts remove almost all of it. With few gifts, a table over all subsets takes O(n * 2^n).

```python
def fair_shares(gifts, people):
    share, rest = divmod(sum(gifts), people)
    if rest or len(gifts) < people or max(gifts) > share:
        return False
    gifts.sort(reverse=True)
    totals = [0] * people

    def give(i):
        if i == len(gifts):
            return True
        tried = set()
        for person in range(people):
            total = totals[person]
            if total in tried or total + gifts[i] > share:
                continue
            tried.add(total)
            totals[person] += gifts[i]
            if give(i + 1):
                return True
            totals[person] -= gifts[i]
        return False

    return give(0)
```
