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
