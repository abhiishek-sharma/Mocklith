---
title: Strings and tries
summary: Compare, group and search text with simple counts and prefixes.
---

## Shared beginning
Level: basic
Function: shared_beginning(words: string[]) -> string

Return the longest text that every word in `words` starts with, or an empty string. The list has at least one word.

Cases:
["flower", "flow", "flight"] => "fl"
["dog", "racecar", "car"] => ""
["alone"] => "alone"
["ab", "abc", "abcd"] => "ab"
["same", "same"] => "same"

Hint: The answer cannot be longer than the shortest word.
Approach: Take the first word and shorten it until every word starts with it. Time O(total letters).

```python
def shared_beginning(words):
    start = words[0]
    for word in words:
        while not word.startswith(start):
            start = start[:-1]
    return start
```

## Shorten repeated letters
Level: basic
Function: shorten(text: string) -> string

Replace each run of the same letter with the letter and the length of the run. Leave out the number when the run has length 1.

Cases:
"aabcccccaaa" => "a2bc5a3"
"abc" => "abc"
"" => ""
"zzzzzzzzzzzz" => "z12"
"aAa" => "aAa"

Hint: Move to the end of the current run before you write anything.
Approach: Go through the text run by run and collect the parts in a list. Joining a list at the end is safer than adding to a string again and again, which can copy the text each time. Time O(n).

```python
def shorten(text):
    parts = []
    start = 0
    for i in range(1, len(text) + 1):
        if i == len(text) or text[i] != text[start]:
            parts.append(text[start] + (str(i - start) if i - start > 1 else ""))
            start = i
    return "".join(parts)
```

## The first letter that stands alone
Level: basic
Function: lone_letter(text: string) -> int

Return the position of the first letter in `text` that appears only once in the whole text, or -1 if there is none. Positions are counted from 0. `text` holds lowercase letters only.

Cases:
"teepee" => 0
"noon" => -1
"" => -1
"q" => 0
"aabcbcd" => 6
"zzxzyx" => 4
"abcdefghijabcdefghijabcdefghijabcdefghijabcdefghijkabcdefghij" => 50

Hint: You cannot know that a letter is alone before you have seen the whole text.
Approach: Count all letters in one pass. In a second pass, return the first position whose letter has a count of one. Time O(n), and the memory is fixed for 26 letters. Searching the rest of the text again for each letter takes O(n^2).

```python
def lone_letter(text):
    counts = {}
    for letter in text:
        counts[letter] = counts.get(letter, 0) + 1
    for position, letter in enumerate(text):
        if counts[letter] == 1:
            return position
    return -1
```

## Say the words backwards
Level: basic
Function: flip_words(sentence: string) -> string

Words are separated by one or more spaces, and there can be spaces at the start. Return the words in reversed order with exactly one space between them and none at the ends. The letters inside a word keep their order.

Cases:
"see you soon" => "soon you see"
"  red   blue" => "blue red"
"" => ""
"hello" => "hello"
"a b a c" => "c a b a"
"one, two. three!" => "three! two. one,"
"  x y  z" => "z y x"
"w0 w1 w2 w3 w4 w5 w6 w7 w8 w9 w10 w11 w12 w13 w14 w15 w16 w17 w18 w19 w20 w21 w22 w23 w24 w25 w26 w27 w28 w29 w30 w31 w32 w33 w34 w35 w36 w37 w38 w39" => "w39 w38 w37 w36 w35 w34 w33 w32 w31 w30 w29 w28 w27 w26 w25 w24 w23 w22 w21 w20 w19 w18 w17 w16 w15 w14 w13 w12 w11 w10 w9 w8 w7 w6 w5 w4 w3 w2 w1 w0"

Hint: First get the clean words, then think about the order.
Approach: Collect the words, skipping all extra spaces, and join them from last to first. Time O(n), memory O(n). If you may only change an array of letters in place, reverse the whole array first and then each word by itself. Splitting at every single space is a common slip, because it creates empty words.

```python
def flip_words(sentence):
    return " ".join(reversed(sentence.split()))
```

## Numbers carved in stone
Level: basic
Function: carved_number(text: string) -> int

Old buildings show years in Roman numerals. The letters stand for these values: I is 1, V is 5, X is 10, L is 50, C is 100, D is 500 and M is 1000. The values are added, but a letter that stands directly before a larger one is subtracted, so IX is 9 and XC is 90. Return the number that `text` shows. `text` is always a valid numeral.

Cases:
"XIV" => 14
"MMXXVI" => 2026
"I" => 1
"IV" => 4
"CDXLIV" => 444
"MDCLXVI" => 1666
"MCMLXXXIX" => 1989
"MMMDCCCLXXXVIII" => 3888

Hint: When does a letter count as minus? You need to look at one more letter.
Approach: Go through the letters and compare each value with the next one. If the next is larger, subtract the value, otherwise add it. Time O(n), memory O(1). No list of special pairs such as IV and IX is needed. The last letter has no next one and is always added.

```python
def carved_number(text):
    values = {"I": 1, "V": 5, "X": 10, "L": 50, "C": 100, "D": 500, "M": 1000}
    total = 0
    for letter, following in zip(text, text[1:] + text[-1]):
        if values[letter] < values[following]:
            total -= values[letter]
        else:
            total += values[letter]
    return total
```

## Longest mirrored part
Level: intermediate
Function: longest_mirror(text: string) -> string

Return the longest run of neighbouring characters in `text` that reads the same in both directions. If there are several, return the first.

Cases:
"babad" => "bab"
"cbbd" => "bb"
"a" => "a"
"" => ""
"xyracecarzz" => "racecar"
"abacdfgdcaba" => "aba"

Hint: Every mirrored text has a middle. How many possible middles are there?
Hint: The middle can be one letter or the gap between two letters.
Approach: Try each letter and each gap as the middle, and grow outward while both sides match. There are 2n - 1 middles, so the time is O(n^2) with no extra memory.

```python
def longest_mirror(text):
    best = ""
    for middle in range(len(text)):
        for left, right in ((middle, middle), (middle, middle + 1)):
            while left >= 0 and right < len(text) and text[left] == text[right]:
                left -= 1
                right += 1
            if right - left - 1 > len(best):
                best = text[left + 1 : right]
    return best
```

## Words for each prefix
Level: intermediate
Function: count_prefixes(words: string[], prefixes: string[]) -> int[]

For each text in `prefixes`, return how many of the `words` start with it. A word counts for itself, and repeated words count each time.

Cases:
["car", "card", "care", "dog"], ["car", "do", "x"] => [3, 1, 0]
["a", "a"], ["a", "aa"] => [2, 0]
[], ["q"] => [0]
["tree", "trie", "try"], ["t", "tr", "tri", "tree"] => [3, 3, 1, 1]

Hint: Checking every word for every prefix repeats a lot of work.
Hint: A trie stores shared beginnings only once. What could you store in each node?
Approach: Build a trie and add 1 to a counter in each node a word passes through. A prefix is answered by walking to its node. Building costs O(all letters in the words), and each question costs only the length of the prefix.

```python
def count_prefixes(words, prefixes):
    root = {}
    for word in words:
        node = root
        for letter in word:
            node = node.setdefault(letter, {})
            node["count"] = node.get("count", 0) + 1
    answers = []
    for prefix in prefixes:
        node = root
        for letter in prefix:
            node = node.get(letter, {})
        answers.append(node.get("count", 0))
    return answers
```

## Read a number from messy text
Level: intermediate
Function: read_number(text: string) -> int

Read a whole number from the start of `text`. First skip all spaces. Then there may be one sign, `+` or `-`. Then read digits until something else comes or the text ends, and ignore the rest. If there is no digit at that place, return 0. If the number is above 1000000000, return 1000000000, and if it is below -1000000000, return -1000000000.

Cases:
"  42 apples" => 42
"-7.5" => -7
"" => 0
"+-3" => 0
"abc 5" => 0
"00012" => 12
"- 8" => 0
"-99999999999999999999" => -1000000000

Hint: Write down the steps in order: spaces, sign, digits. What can stop each of them?
Approach: Move one position through the text in three phases. Build the number digit by digit as value * 10 + digit. In a language with fixed size integers, test for the limit before you multiply, because the value would overflow first. Time O(n), memory O(1). Good tests are: only a sign, two signs, a space after the sign, zeros in front, and a very long number.

```python
def read_number(text):
    limit = 1_000_000_000
    place = 0
    while place < len(text) and text[place] == " ":
        place += 1
    sign = 1
    if place < len(text) and text[place] in "+-":
        sign = -1 if text[place] == "-" else 1
        place += 1
    number = 0
    while place < len(text) and "0" <= text[place] <= "9":
        number = min(number * 10 + int(text[place]), limit)
        place += 1
    return sign * number
```

## Count the mirrored parts
Level: intermediate
Function: count_mirrored(text: string) -> int

Return how many runs of one or more neighbouring letters in `text` read the same in both directions. Runs at different places count separately, even if they look the same.

Cases:
"noon" => 6
"abc" => 3
"" => 0
"aaaa" => 10
"abacaba" => 12
"xyyxz" => 7
"ababababababababababababababababababababababababab" => 650
"mmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmm" => 1830

Hint: Every mirrored run has a middle. How many runs share one middle?
Approach: Take each letter and each gap between two letters as the middle and grow outward while both sides are equal. Each successful step is one more mirrored run. There are 2n - 1 middles, so the time is O(n^2) and the memory O(1). Testing all runs one by one takes O(n^3). A special method by Manacher needs only O(n), but interviews rarely ask for it.

```python
def count_mirrored(text):
    found = 0
    for middle in range(2 * len(text) - 1):
        left = middle // 2
        right = left + middle % 2
        while left >= 0 and right < len(text) and text[left] == text[right]:
            found += 1
            left, right = left - 1, right + 1
    return found
```

## Multiply very long numbers
Level: intermediate
Function: long_product(first: string, second: string) -> string

Both texts are whole numbers of zero or more, without extra zeros in front. Return their product as text, also without extra zeros in front. The numbers can be far too long for an integer type, so do not convert the whole texts into numbers.

Cases:
"12", "34" => "408"
"0", "98765" => "0"
"1", "1" => "1"
"99", "99" => "9801"
"5", "20" => "100"
"1000", "1000" => "1000000"
"7", "142857142857142857142857" => "999999999999999999999999"
"9999999999999999999999999999999999999999", "99999999999999999999999999999999999" => "999999999999999999999999999999999989999900000000000000000000000000000000001"

Hint: Multiply the way you do on paper. To which place does the product of two digits belong?
Approach: The digit i places from the end times the digit j places from the end belongs i + j places from the end. Add all products into a list with room for both lengths, then carry from the back to the front. Time O(n * m), memory O(n + m). Drop the zeros in front, but keep one if the result is 0. Adding up long texts row by row also works and is slower to write.

```python
def long_product(first, second):
    digits = [0] * (len(first) + len(second))
    for i, a in enumerate(reversed(first)):
        for j, b in enumerate(reversed(second)):
            digits[i + j] += int(a) * int(b)
    for i in range(len(digits) - 1):
        digits[i + 1] += digits[i] // 10
        digits[i] %= 10
    return "".join(map(str, reversed(digits))).lstrip("0") or "0"
```

## A word list with unknown letters
Level: intermediate
Function: known_shapes(words: string[], shapes: string[]) -> int[]

`words` holds lowercase words. In each text of `shapes`, a dot stands for exactly one unknown letter, and every other character is a lowercase letter. For each shape, return 1 if at least one word fits it completely, and 0 if none does. There can be many shapes.

Cases:
["lamp", "land", "sand"], ["la.p", ".and", "l.."] => [1, 1, 0]
["a"], [".", "b"] => [1, 0]
[], ["."] => [0]
["go", "gone"], ["go", "gon", "....", "go.."] => [1, 0, 1, 1]
["tin", "ton", "sin"], ["son", "s.n", "to.", "..a", "tin."] => [0, 1, 1, 0, 0]
["aaa", "aab"], ["..a", "..b", "..c", "aa"] => [1, 1, 0, 0]
["xxx", "xxy", "xxz", "xyx", "xyy", "xyz", "xzx", "xzy", "xzz", "yxx", "yxy", "yxz", "yyx", "yyy", "yyz", "yzx", "yzy", "yzz", "zxx", "zxy", "zxz", "zyx", "zyy", "zyz", "zzx", "zzy", "zzz"], ["...", "z.y", "zy.x", "x.a", "..z"] => [1, 1, 0, 0, 1]

Hint: Without dots, a set would do. Which structure lets you try all next letters at a dot?
Approach: Store the words in a trie and mark the nodes where a word ends. A normal letter follows one link, a dot tries all links of the node. The shape fits if some way ends at a marked node. Building takes O(all letters). A shape without dots takes O(length), and one with many dots can visit much of the trie. Reaching a node is not enough: the word must end there, so gon does not fit when only gone is stored.

```python
def known_shapes(words, shapes):
    root = {}
    for word in words:
        node = root
        for letter in word:
            node = node.setdefault(letter, {})
        node["end"] = True

    def fits(shape):
        nodes = [root]
        for symbol in shape:
            if symbol == ".":
                nodes = [node[key] for node in nodes for key in node if key != "end"]
            else:
                nodes = [node[symbol] for node in nodes if symbol in node]
        return any("end" in node for node in nodes)

    return [int(fits(shape)) for shape in shapes]
```

## Three tips while you type
Level: intermediate
Function: typing_tips(products: string[], typed: string) -> string[]

Someone types the word `typed` letter by letter. After each letter, the shop shows up to three products that start with everything typed so far, the first ones by the alphabet. Return one text per letter: the tips with one space between them, or `-` if no product fits. All products are different and hold lowercase letters only, and `typed` has at least one letter.

Cases:
["pen", "pear", "pea", "pencil"], "pen" => ["pea pear pen", "pea pear pen", "pen pencil"]
["cup"], "cat" => ["cup", "-", "-"]
[], "a" => ["-"]
["b", "ba", "bab", "baba"], "baba" => ["b ba bab", "ba bab baba", "bab baba", "baba"]
["zoo", "zone", "zebra"], "zo" => ["zebra zone zoo", "zone zoo"]
["mat", "map", "mast", "man", "mad", "market"], "mar" => ["mad man map", "mad man map", "market"]
["abed", "abeb", "abec", "abea", "abdd", "abdb", "abdc", "abda", "abcd", "abcb", "abcc", "abca", "abbd", "abbb", "abbc", "abba", "abad", "abab", "abac", "abaa"], "abce" => ["abaa abab abac", "abaa abab abac", "abca abcb abcc", "-"]

Hint: If the products are sorted, where are all the ones with the same beginning?
Approach: Sort the products. All products with a certain beginning stand next to each other, and the first of them is the place where the beginning itself would be inserted. Find it with binary search and check the next three products. Time O(n log n) for the sorting and O(log n) comparisons per letter. A trie that stores three tips in each node answers each letter in O(1), at the price of more memory.

```python
from bisect import bisect_left


def typing_tips(products, typed):
    products.sort()
    tips = []
    for length in range(1, len(typed) + 1):
        start = typed[:length]
        place = bisect_left(products, start)
        fitting = [name for name in products[place : place + 3] if name.startswith(start)]
        tips.append(" ".join(fitting) or "-")
    return tips
```

## Split text into known words
Level: advanced
Function: can_segment(text: string, words: string[]) -> bool

Return true if `text` can be cut into pieces that are all in `words`. A word can be used more than once.

Cases:
"notebook", ["note", "book"] => true
"applepenapple", ["apple", "pen"] => true
"catsandog", ["cats", "dog", "sand", "and", "cat"] => false
"aaaaaaaaaaaaaaaaaaaab", ["a", "aa", "aaa"] => false
"go", ["go"] => true

Hint: Trying every cut again and again is slow. The fourth example shows it.
Hint: Remember for each position whether the text up to there can be cut.
Approach: A position can be reached if some word ends there and started at a position that can be reached. Fill this in from left to right. Time O(n * words * length).

```python
def can_segment(text, words):
    reachable = [True] + [False] * len(text)
    for end in range(1, len(text) + 1):
        reachable[end] = any(
            text.endswith(word, 0, end) and len(word) <= end and reachable[end - len(word)]
            for word in words
        )
    return reachable[-1]
```

## Find a text inside another
Level: advanced
Function: find_text(text: string, wanted: string) -> int[]

Return all positions in `text` where `wanted` starts, from small to large. The places may overlap. `wanted` is not empty. Aim for O(n + m) time, where n and m are the two lengths, and do not use a built-in search.

Cases:
"banana", "ana" => [1, 3]
"river", "sea" => []
"", "x" => []
"aaaaa", "aa" => [0, 1, 2, 3]
"abcabcabx", "abcabx" => [3]
"abaababaaba", "abaaba" => [0, 5]
"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaabaaaaaaaaaaaaaaaaaaaa", "aaaaaaaaaaaaaaaaaaab" => [26]
"xyxyxyxzxyxyxyxzxyxyxyxzxyxyxyxzxyxyxyxzxyxyxyxz", "xyxyxz" => [2, 10, 18, 26, 34, 42]

Hint: After several letters matched and the next one fails, you already know the last letters of the text.
Hint: Which start of the wanted text is also an end of the part that matched?
Approach: First work out, for each start of `wanted`, the length of its longest shorter start that is also its end. While reading the text, keep how many letters match. On a mismatch, fall back to that shorter length and do not go back in the text. The matched length grows by at most one per letter, so there are at most as many steps back, and the time is O(n + m). The memory is O(m). The simple way compares again from each position and can take O(n * m), as with many equal letters.

```python
def find_text(text, wanted):
    fallback = [0] * len(wanted)

    def advance(matched, letter):
        while matched and (matched == len(wanted) or wanted[matched] != letter):
            matched = fallback[matched - 1]
        return matched + 1 if wanted[matched] == letter else 0

    for i in range(1, len(wanted)):
        fallback[i] = advance(fallback[i - 1], wanted[i])
    places = []
    matched = 0
    for i, letter in enumerate(text):
        matched = advance(matched, letter)
        if matched == len(wanted):
            places.append(i - len(wanted) + 1)
    return places
```

## All hidden words in a letter grid
Level: advanced
Function: hidden_words(grid: string[], words: string[]) -> string[]

Each text in `grid` is one row of lowercase letters, and all rows have the same length. A word is hidden in the grid if you can read it by moving up, down, left or right from letter to letter without using a cell twice. Return all `words` that are hidden, sorted by the alphabet. All words are different. There can be many words, so do not search the grid again for each one.

Cases:
["cat", "ore", "dog"], ["core", "tea", "dot", "care"] => ["care", "core"]
["ab"], ["ba", "aba"] => ["ba"]
["z"], ["z", "zz"] => ["z"]
["aa", "aa"], ["aaaa", "a", "aaaaa", "aaa"] => ["a", "aaa", "aaaa"]
["abc", "def"], [] => []
["sun", "ran", "win"], ["sun", "sunn", "run", "naan", "nani", "sura", "war"] => ["sun", "sunn"]
["aaaaa", "aaaaa", "aaaaa", "aaaaa", "aaaaa"], ["aaaaaaaab", "baaaaaaaa", "aaaaaaaaaa"] => ["aaaaaaaaaa"]
["stone", "aeiou", "rldnt", "beach"], ["star", "tea", "stare", "nine", "each", "lead", "ache", "note", "one", "sea"] => ["each", "lead", "note", "one", "tea"]

Hint: Many words share their first letters. How can one walk through the grid look for all of them?
Hint: Stop a walk as soon as no word starts with the letters read so far.
Approach: Put the words in a trie and start a depth-first search at each cell, moving through the grid and the trie together. If the trie has no link for the next letter, stop. At a node where a word ends, note the word and delete the mark, so it is found once. Removing empty branches from the trie afterwards saves a lot of time, because the search no longer looks for finished words. Worst case O(cells * 3^length), independent of the number of words.

```python
def hidden_words(grid, words):
    root = {}
    for word in words:
        node = root
        for letter in word:
            node = node.setdefault(letter, {})
        node["word"] = word
    cells = {(r, c): letter for r, row in enumerate(grid) for c, letter in enumerate(row)}
    found = []

    def search(cell, node):
        letter = cells.get(cell)
        if letter not in node:
            return
        below = node[letter]
        if "word" in below:
            found.append(below.pop("word"))
        r, c = cell
        cells[cell] = None
        for near in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
            search(near, below)
        cells[cell] = letter
        if not below:
            del node[letter]

    for cell in list(cells):
        search(cell, root)
    return sorted(found)
```

## Lines of equal width
Level: advanced
Function: even_lines(words: string[], width: int) -> string[]

Set the words in lines of exactly `width` characters, in the given order, with as many words per line as fit. Between two words of a line there is at least one dot. Spread the dots of a line as evenly as possible. If they do not divide evenly, the gaps further left get one more dot. The last line, and any line with a single word, has one dot between its words and is filled with dots at its end. There is at least one word, and no word is longer than `width`.

Cases:
["we", "all", "like", "tea"], 9 => ["we....all", "like.tea."]
["a", "b"], 5 => ["a.b.."]
["sun"], 3 => ["sun"]
["sun"], 6 => ["sun..."]
["one", "two", "three", "four", "five"], 12 => ["one......two", "three...four", "five........"]
["x", "y", "z", "longest"], 7 => ["x..y..z", "longest"]
["a", "bb", "c", "dd", "e", "ff", "g"], 8 => ["a..bb..c", "dd..e.ff", "g......."]
["to", "write", "good", "code", "you", "must", "read", "a", "lot", "of", "code", "first"], 16 => ["to...write..good", "code...you..must", "read..a..lot..of", "code.first......"]

Hint: Split the job in two: choose the words of a line, then share out the dots.
Hint: With g gaps and d dots, how many does each gap get, and how many are left over?
Approach: Take words while their letters plus one dot per gap still fit. For a full line, divide the free dots by the number of gaps: each gap gets the quotient, and the first gaps get one more until the remainder is used up. Handle a line with one word and the last line apart, because there are no gaps to divide by or no stretching. Time and memory are linear in the size of the result. Off-by-one mistakes in the width test are the main risk, so test a line that fits exactly.

```python
def even_lines(words, width):
    lines = []
    line, letters = [], 0
    for word in words:
        if letters + len(line) + len(word) > width:
            gaps = max(len(line) - 1, 1)
            size, extra = divmod(width - letters, gaps)
            text = ""
            for i, part in enumerate(line):
                text += part
                if i < gaps:
                    text += "." * (size + (i < extra))
            lines.append(text)
            line, letters = [], 0
        line.append(word)
        letters += len(word)
    lines.append(".".join(line).ljust(width, "."))
    return lines
```
