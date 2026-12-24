---
title: The basics
level: basic
---

## Literals and special characters
A regular expression, or regex, is a pattern that describes text. Most characters stand for themselves, so `cat` finds the letters c, a, t in a row, even inside `concatenate`. Some characters are special: `. ^ $ * + ? ( ) [ ] { } | \`. A dot, for example, matches almost any single character. To match a special character itself, put a backslash before it, so `\.` means a real dot. In Python, write patterns as raw strings such as `r"\."`, so Python does not treat the backslash as its own escape. Forgetting to escape the dot is a very common mistake, because the pattern still seems to work.

```python
import re

names = ["v1.2", "v1x2", "v1-2"]
print([n for n in names if re.search(r"1.2", n)])
print([n for n in names if re.search(r"1\.2", n)])
```

Output:
```text
['v1.2', 'v1x2', 'v1-2']
['v1.2']
```

### Key points

- An unescaped dot matches almost any character, including a real dot.

### Questions

Question: Why can a pattern with an unescaped dot pass your first test and still be wrong?
Answer: An unescaped dot matches almost any character, including a real dot. The expected text matches, but so does text with any other character in that place, which you see only if you test wrong inputs too.

## Character classes
Square brackets match one character from a set. `[abc]` matches a, b or c, `[0-9]` matches a digit, and a caret at the start turns it around, so `[^0-9]` matches anything that is not a digit. Shorthands save typing: `\d` is a digit, `\w` is a letter, digit or underscore, and `\s` is white space. Their capital forms mean the opposite. A class matches exactly one character, however long the list is. Also check your language: in Python, `\d` and `\w` on normal strings match digits and letters from other scripts too, while in JavaScript they match only the basic Latin ones.

```python
import re

text = "Room B12, seat 7"
print(re.findall(r"[A-Z]\d", text))
print(re.findall(r"\d", text))
print(re.sub(r"[^A-Za-z0-9]", "", text))
```

Output:
```text
['B1']
['1', '2', '7']
RoomB12seat7
```

### Key points

- It matches exactly one character from the set.

### Questions

Question: How many characters does [a-z0-9] match, and what does a caret at the start of the brackets change?
Answer: It matches exactly one character from the set. A caret at the start inverts the set, so the class matches one character that is not in it.

## Repeats and anchors
Quantifiers say how often the thing before them may appear: `*` is zero or more, `+` is one or more, `?` is zero or one, and `{2,4}` is two to four. Anchors match a position, not a character: `^` is the start and `$` is the end. A search looks for the pattern anywhere, so to check that a whole value is valid you must anchor both ends or use a function that tests the full string. In Python, `$` also matches just before a final newline, so `re.fullmatch` is the safer check for input.

```python
import re

for code in ["AB123", "xAB123x", "AB12"]:
    found = bool(re.search(r"[A-Z]{2}\d{3}", code))
    valid = bool(re.fullmatch(r"[A-Z]{2}\d{3}", code))
    print(code, found, valid)
```

Output:
```text
AB123 True True
xAB123x True False
AB12 False False
```

### Key points

- A search succeeds if the pattern appears anywhere inside the text.

### Questions

Question: You validate a product code with a search and wrong values get through. What is the likely mistake?
Answer: A search succeeds if the pattern appears anywhere inside the text. To validate, the pattern must cover the whole value, with an anchor at both ends or a full match function.
