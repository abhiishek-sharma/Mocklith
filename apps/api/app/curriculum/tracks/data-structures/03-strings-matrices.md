---
title: Strings and matrices
level: basic
---

## How strings are stored and built
A string looks like an array of characters, and most of its costs come from that. Reading the first item is cheap, searching walks through it, and joining copies. But two facts make strings special: in many languages they cannot change, and a "character" is not always one byte.

### Strings that cannot change

In Python, Java, JavaScript, C# and Go, strings are **immutable**. Once a string exists, its content stays the same. `text[0] = "J"` is an error in Python. A method such as `upper()` returns a new string and leaves the old one alone.

This has good sides. A string can be shared without fear, it can be a key in a hash table, and its hash can be stored once. The bad side is that every change builds a new string.

So this innocent loop can be quadratic:

```python
def copied_letters(parts):
    """Letters copied when each += builds a new string."""
    length = copied = 0
    for part in parts:
        length += len(part)
        copied += length
    return copied


words = ["data"] * 1000
print(copied_letters(words))
print(sum(len(word) for word in words))
print("-".join(["load", "sort", "save"]))
```

Output:
```text
2002000
4000
load-sort-save
```

With 1,000 words of four letters, the loop copies two million letters to build a text of 4,000. CPython can sometimes extend a string in place when nobody else uses it, so the slow case does not always show. Do not rely on it. Collect the parts in a list and join them once. That is O(n) in total.

| Language | Build text piece by piece with |
|---|---|
| Python | a list and `"".join(parts)`, or `io.StringIO` |
| Java | `StringBuilder` |
| C++ | `std::string` with `+=`, which changes in place |
| JavaScript | an array and `join("")`, or `+=`, which engines optimize well |
| Go | `strings.Builder` |

Java's `StringBuilder` is a dynamic array of characters, with the same amortized cost for an append. In C++, a `std::string` is mutable, so `+=` is an append at the end.

### Comparing strings

Comparing two strings costs up to the length of the shorter one, because the letters are compared one by one until a difference is found. So sorting n strings of length m is not O(n log n) but up to O(m × n log n). In Java, `==` on strings compares references, not text. Use `equals`.

```java
public class Main {
    public static void main(String[] args) {
        String typed = new String("yes");
        System.out.println(typed == "yes");
        System.out.println(typed.equals("yes"));
        StringBuilder line = new StringBuilder();
        for (int i = 1; i <= 3; i++) line.append(i).append(';');
        System.out.println(line);
    }
}
```

Output:
```text
false
true
1;2;3;
```

### Characters and bytes

A computer stores bytes, so each character needs a number, and each number needs a rule for how to write it as bytes. **Unicode** gives a number, called a **code point**, to every character of all writing systems. **UTF-8** is the most common rule for the bytes. It uses one byte for English letters and two to four bytes for everything else.

```python
for text in ("cat", "é", "नमस्ते", "日本"):
    print(len(text), len(text.encode("utf-8")))

print(ord("A"), chr(66), ord("e") - ord("a"))
print("straße".upper(), "Straße".casefold() == "STRASSE".casefold())
```

Output:
```text
3 3
1 2
6 18
2 6
65 B 4
STRASSE True
```

This has practical results.

- The length depends on what you count. Python counts code points, Java and JavaScript count 16-bit units, and Go's `len` counts bytes.
- What a reader sees as one character can be several code points. The Hindi word above has six code points, but a reader sees fewer characters.
- In UTF-8 the position of character number i cannot be calculated, because the characters have different sizes. Python avoids this by storing each string with one fixed width per character: 1, 2 or 4 bytes, whichever is enough for the widest character.

`ord` and `chr` go between a character and its number. The expression `ord(c) - ord("a")` maps the letters a to z to 0 to 25. With it, an array of 26 numbers can count letters without a hash table. Ask in the interview whether the text has only lower-case English letters before you use this.

### Common operations and their costs

| Operation in Python | Cost, n = length of the text |
|---|---|
| `text[i]`, `len(text)` | O(1) |
| `text[a:b]` | O(b - a), a copy |
| `a + b` | O(len(a) + len(b)) |
| `a == b` | O(n) in the worst case |
| `part in text` | near O(n) in recent versions |
| `text.split()`, `text.replace(a, b)` | O(n) for a short pattern |
| `sorted(text)` | O(n log n) |

### Exercise

Write `compress(text)`. It replaces each run of equal letters by the letter and the count: `"aaabcc"` becomes `"a3b1c2"`. If the result is not shorter than the original, return the original. Build the result without repeated string joins in the loop.

### Solution

```python
def compress(text):
    parts = []
    start = 0
    for end in range(1, len(text) + 1):
        if end == len(text) or text[end] != text[start]:
            parts.append(f"{text[start]}{end - start}")
            start = end
    packed = "".join(parts)
    return packed if len(packed) < len(text) else text


print(compress("aaabccccc"), compress("abc"), repr(compress("")))
```

Output:
```text
a3b1c5 abc ''
```

`start` marks the beginning of the current run. The loop goes one step past the end, so the last run is closed by the same code as the others. An empty text works too: nothing is added, and the result is the original.

### Key points

- Strings are immutable in most languages, so every change makes a copy.
- Collect parts and join them once, or use a builder, instead of `+=` in a loop.
- Comparing strings costs time in proportion to their length.
- One visible character can be several code points, and one code point can be several bytes.

### Questions

Question: Why can building a long string with += in a loop be slow?
Answer: Strings are immutable, so each += may create a new string and copy all letters so far. The copies add up to O(n²) for a text of n letters. Collecting the parts in a list and joining once, or using a StringBuilder in Java, is O(n).

Question: What advantages do immutable strings have?
Answer: They can be shared between parts of a program and between threads without copies or locks. They are safe as hash table keys, because their hash cannot change, and the hash can be stored after the first calculation. The price is that every edit creates a new string.

Question: Why is the length of a text not the same in every language?
Answer: Each language counts different units. Python counts Unicode code points, Java and JavaScript count 16-bit units, and Go's len counts bytes. For text outside English these numbers differ, and none of them is always the number of characters that a reader sees.

## Sliding windows over strings
Many string questions ask for a **substring**, a part of neighboring letters, that is the longest or the shortest with some property. Trying all substrings takes O(n²) of them, and checking each costs more. A **sliding window** finds the answer in one pass.

A window is a range from `left` to `right`. The right end moves forward one letter at a time. When the window breaks the rule, the left end moves forward until the rule holds again. Both ends only move forward, so together they make at most 2n steps.

### The longest substring without repeats

For `"abcab"`, the longest part without a repeated letter is `"abc"`.

```text
text    a  b  c  a  b
        [a]
        [a  b]
        [a  b  c]            length 3
           [b  c  a]         a was repeated: left moves past the old a
              [c  a  b]      b was repeated: left moves past the old b
```

Store for each letter the last place where you saw it. Then `left` can jump at once.

```python
def longest_unique(text):
    last_seen = {}
    left = best = 0
    for right, letter in enumerate(text):
        if letter in last_seen and last_seen[letter] >= left:
            left = last_seen[letter] + 1
        last_seen[letter] = right
        best = max(best, right - left + 1)
    return best


print(longest_unique("abcab"), longest_unique("abba"), longest_unique(""))
```

Output:
```text
3 2 0
```

The check `last_seen[letter] >= left` is important. In `"abba"`, the last `a` was seen at index 0, but the window already starts at index 2. Without the check, `left` would jump back, and the answer would be wrong. `"abba"` is the test that finds this bug.

### The shortest window that contains enough

Problem: find the shortest part of `text` that contains all letters of `needed`, with their counts. Here the window grows until it is good enough, and then it shrinks as long as it stays good.

```python
from collections import Counter


def smallest_window(text, needed):
    missing = Counter(needed)
    open_letters = len(needed)
    left = 0
    best = ""
    for right, letter in enumerate(text):
        if missing[letter] > 0:
            open_letters -= 1
        missing[letter] -= 1
        while open_letters == 0:
            window = text[left:right + 1]
            if not best or len(window) < len(best):
                best = window
            missing[text[left]] += 1
            if missing[text[left]] > 0:
                open_letters += 1
            left += 1
    return best


print(smallest_window("ADOBECODEBANC", "ABC"))
print(repr(smallest_window("aab", "bb")))
```

Output:
```text
BANC
''
```

`missing` tells how many more of each letter are needed. A negative number means that the window has more than enough. `open_letters` counts what is still missing in total, so that the test "is the window good?" is a single comparison and not a loop over all letters.

> The code cuts out a slice each time it finds a good window, which costs extra. In a strict O(n) version, store the two borders and cut once at the end.

### A window with a fixed length

Problem: find all places in `text` where some arrangement of the letters of `word` starts. Such an arrangement is an **anagram**. All windows have the length of `word`. When the window moves one step, one letter enters and one leaves, so the counts are updated in O(1).

```python
from collections import Counter


def anagram_places(text, word):
    size = len(word)
    wanted, window = Counter(word), Counter()
    found = []
    for right, letter in enumerate(text):
        window[letter] += 1
        if right >= size:
            window[text[right - size]] -= 1
        if window == wanted:
            found.append(right - size + 1)
    return found


print(anagram_places("cbaebabacd", "abc"))
```

Output:
```text
[0, 6]
```

Since Python 3.10, two `Counter` objects are equal even if one of them has entries with a count of 0. In older versions, delete an entry when it reaches 0. The comparison costs at most one step per different letter, which is a constant for a fixed alphabet.

### When a window works

Ask one question: **if a window breaks the rule, does every larger window that contains it break the rule too?** For "no repeated letter" the answer is yes, so moving `left` forward never skips a solution. For "the sum is exactly k" with negative numbers the answer is no, and you need prefix sums, as in the lesson on them.

| Problem | Window |
|---|---|
| longest part with some limit | grow each step, shrink while the limit is broken |
| shortest part that is good enough | grow until good, shrink while still good |
| something for each block of k items | fixed length, add one and remove one |

### Palindromes are different

A **palindrome** reads the same from both ends, such as "level". A window does not work: "xlevely" shows that a longer part can be good even if the current one is not. Instead, start from each center and grow outward while the two letters are equal. There are 2n - 1 centers, because an even palindrome has its center between two letters.

### Exercise

Write `longest_palindrome(text)` with the center method. For `"babad"` it returns `"bab"`, the first of the longest ones.

### Solution

```python
def longest_palindrome(text):
    best = ""
    for center in range(len(text)):
        for right in (center, center + 1):
            left = center
            while left >= 0 and right < len(text) and text[left] == text[right]:
                left -= 1
                right += 1
            found = text[left + 1:right]
            if len(found) > len(best):
                best = found
    return best


print(longest_palindrome("babad"), longest_palindrome("cbbd"))
```

Output:
```text
bab bb
```

After the loop, `left` and `right` are one step outside the palindrome, so the slice starts at `left + 1`. The time is O(n²) and the extra space is O(1), apart from the result. A linear method exists, but interviewers rarely expect it.

### Key points

- A sliding window moves both ends only forward, so it needs O(n) steps.
- It works when a broken window stays broken as it grows.
- Keep a count that tells at once whether the window is good.
- For palindromes, grow outward from each center instead.

### Questions

Question: Why is a sliding window O(n), although there is a while loop inside the for loop?
Answer: The left end only moves forward and never passes the right end. So the inner loop runs at most n times in total, over the whole program. Together both ends make at most 2n steps.

Question: In the longest substring without repeats, why must you compare the last position with the left border?
Answer: The letter may have been seen before the window started. That old position no longer matters. Without the check, the left border could jump backwards and the window would contain a repeat, as with "abba".

Question: How do you test whether two strings are anagrams, and what does it cost?
Answer: Count the letters of both and compare the counts, which is O(n) time and constant space for a fixed alphabet. Sorting both strings and comparing also works, in O(n log n). First compare the lengths, since different lengths cannot match.

Question: When does the sliding window method fail?
Answer: When a longer window can repair a broken one, so that moving the left border may skip a solution. Sums with negative numbers and palindromes are examples. Then I use prefix sums with a hash map, or grow from the center.

## Matrices in memory and in interviews
A **matrix** is a table of rows and columns. Images, game boards, seat plans and spreadsheets are matrices. Memory, however, is one long row of bytes. So a table must be laid out as a line.

### Row by row

Most languages store the first row, then the second, and so on. This is **row-major order**. The place of a cell is again one calculation.

```text
        col 0  1  2  3
row 0     [ 5  1  7  2 ]
row 1     [ 8  3  6  4 ]          3 rows, 4 columns
row 2     [ 9  0  2  1 ]

in memory:  5 1 7 2 | 8 3 6 4 | 9 0 2 1

place of (row, col) = row * columns + col
place of (1, 2)     = 1 * 4 + 2 = 6
back again:         row = 6 // 4 = 1,   col = 6 % 4 = 2
```

The two formulas are worth remembering. They let you treat a matrix as one array, for example to run a binary search over a matrix that is sorted row after row.

The layout also affects speed. If you visit the cells row by row, you read neighbors in memory. If you visit them column by column, each step jumps by a whole row, and large matrices no longer fit in the cache. Same number of steps, but often much slower in C, Java or NumPy.

### The list of lists trap

In Python a small matrix is usually a list of rows. There is a famous mistake when you create one.

```python
wrong = [[0] * 3] * 2
wrong[0][1] = 7
print(wrong)

right = [[0] * 3 for _ in range(2)]
right[0][1] = 7
print(right)
```

Output:
```text
[[0, 7, 0], [0, 7, 0]]
[[0, 7, 0], [0, 0, 0]]
```

`[row] * 2` repeats the **reference** to one row. Both rows are the same list. The comprehension creates a new row each time. The inner `[0] * 3` is safe, because numbers are immutable.

### Neighbors of a cell

Problems on boards need the cells next to a cell. Write the directions as data, and check the borders in one place.

```python
STEPS = ((-1, 0), (1, 0), (0, -1), (0, 1))


def neighbors(grid, row, col):
    for down, right in STEPS:
        r, c = row + down, col + right
        if 0 <= r < len(grid) and 0 <= c < len(grid[0]):
            yield r, c


board = [[5, 1, 7, 2], [8, 3, 6, 4], [9, 0, 2, 1]]
print([board[r][c] for r, c in neighbors(board, 0, 3)])
```

Output:
```text
[4, 7]
```

Without the lower check, `board[-1]` would silently read the last row.

### Rotate a square by 90 degrees

Problem: rotate an n × n image clockwise, in place. Calculating four positions at once is possible but easy to get wrong. Two simple steps do the same: **transpose** the matrix, which means swapping rows and columns, and then reverse each row.

```text
1 2 3      1 4 7      7 4 1
4 5 6  ->  2 5 8  ->  8 5 2
7 8 9      3 6 9      9 6 3
        transpose   reverse rows
```

```python
def rotate_image(image):
    size = len(image)
    for row in range(size):
        for col in range(row + 1, size):
            image[row][col], image[col][row] = image[col][row], image[row][col]
    for row in image:
        row.reverse()


image = [[1, 2, 3], [4, 5, 6], [7, 8, 9]]
rotate_image(image)
print(image)
```

Output:
```text
[[7, 4, 1], [8, 5, 2], [9, 6, 3]]
```

The inner loop starts at `row + 1`. If it started at 0, every pair would be swapped twice, and nothing would change.

### Spiral order

Problem: read the cells in a spiral, from the outside to the inside. Keep four borders and move each one inward after its side was read.

```python
def spiral(grid):
    top, bottom = 0, len(grid) - 1
    left, right = 0, len(grid[0]) - 1
    out = []
    while top <= bottom and left <= right:
        out += [grid[top][c] for c in range(left, right + 1)]
        top += 1
        out += [grid[r][right] for r in range(top, bottom + 1)]
        right -= 1
        if top <= bottom:
            out += [grid[bottom][c] for c in range(right, left - 1, -1)]
            bottom -= 1
        if left <= right:
            out += [grid[r][left] for r in range(bottom, top - 1, -1)]
            left += 1
    return out


print(spiral([[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12]]))
```

Output:
```text
[1, 2, 3, 4, 8, 12, 11, 10, 9, 5, 6, 7]
```

The two `if` lines matter when only one row or one column is left. Without them that row would be read twice, once in each direction.

### Search in a matrix with sorted rows and columns

Each row grows to the right, and each column grows downward. Start in the **top right corner**. If the value there is too large, its whole column is too large, so go left. If it is too small, its whole row is too small, so go down. Each step removes a row or a column, so the cost is O(rows + columns).

### Sparse matrices

If nearly all cells are zero, storing all of them wastes memory. Store only the others. A dictionary with the key `(row, col)` is the simplest way. Libraries for large calculations use the **compressed sparse row** form: one array with the values, one with their columns, and one that says where each row begins. That is compact and fast to read row by row, but slow to change.

### Exercise

Write `search_sorted(grid, wanted)` with the corner method, for `[[1, 4, 7], [2, 5, 8], [3, 6, 9]]`. It returns the position or None. Look for 6 and for 10.

### Solution

```python
def search_sorted(grid, wanted):
    row, col = 0, len(grid[0]) - 1
    while row < len(grid) and col >= 0:
        if grid[row][col] == wanted:
            return row, col
        if grid[row][col] > wanted:
            col -= 1
        else:
            row += 1
    return None


grid = [[1, 4, 7], [2, 5, 8], [3, 6, 9]]
print(search_sorted(grid, 6), search_sorted(grid, 10))
```

Output:
```text
(2, 1) None
```

The top left corner does not work as a start, because from there both directions lead to larger values and you cannot decide. The bottom left corner works like the top right one.

### Key points

- In row-major order the cell is at row × columns + col, and `//` and `%` go back.
- Visiting row by row is friendly to the cache.
- `[[0] * c] * r` repeats one row, so use a comprehension for the rows.
- Rotate clockwise in place with a transpose and a reversal of each row.

### Questions

Question: What is wrong with `[[0] * 3] * 2` in Python?
Answer: It creates one inner list and stores two references to it. A change in the first row then shows up in the second. Use `[[0] * 3 for _ in range(2)]`, which builds a new list for each row.

Question: Why can summing a large matrix column by column be slower than row by row?
Answer: In row-major storage the cells of a row are neighbors, so one cache line brings several of the next cells. Going down a column jumps a whole row each step, so nearly every step may need a new cache line. The number of additions is the same.

Question: How do you search a matrix whose rows and columns are both sorted?
Answer: Start in the top right corner. A value that is too large rules out its column, and one that is too small rules out its row. So each step removes a row or a column, and the search takes O(rows + columns).

Question: How would you store a matrix with a million rows and columns when only a few million cells are not zero?
Answer: As a sparse matrix that holds only those cells. A dictionary from (row, col) to the value is easy to change. For calculations I would use the compressed sparse row form, which is compact and quick to read row by row.
