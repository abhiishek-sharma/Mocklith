---
title: Regular expressions
group: tools
summary: Describe text patterns to find, check and change text without surprises.
aliases: regex, regexp, regular expression, PCRE
---

# Basic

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

Question: You validate a product code with a search and wrong values get through. What is the likely mistake?
Answer: A search succeeds if the pattern appears anywhere inside the text. To validate, the pattern must cover the whole value, with an anchor at both ends or a full match function.

# Intermediate

## Groups, captures and alternation
Parentheses do two jobs. They group part of a pattern so a quantifier or `|` applies to all of it, and they capture the text that matched so you can read it later. Named groups, written `(?P<name>...)` in Python and `(?<name>...)` in JavaScript, are easier to read than numbers. Use `(?:...)` when you only need the grouping. Alternation with `|` splits everything around it, so `^cat|dog$` means "starts with cat, or ends with dog". Write `^(?:cat|dog)$` if you mean exactly one of the two words.

```python
import re

line = "2031-04-09 ERROR disk full"
m = re.match(r"(?P<date>\d{4}-\d{2}-\d{2}) (?P<level>ERROR|WARN) (.*)", line)
print(m["date"])
print(m["level"])
print(m[3])
print(bool(re.search(r"^cat|dog$", "catalog")))
```

Output:
```text
2031-04-09
ERROR
disk full
True
```

Question: Why does the pattern ^cat|dog$ match the word catalog?
Answer: Alternation covers the whole pattern on each side of the bar. It means text that starts with cat, or text that ends with dog, and catalog starts with cat. A group around the two words fixes it.

## Greedy and lazy matching
Quantifiers are greedy by default. They take as much text as they can, then give some back only if the rest of the pattern needs it. So `<.*>` on a line with two tags matches from the first `<` to the last `>`. Adding `?` makes a quantifier lazy: `<.*?>` takes as little as possible. Often a negated class is better still. `<[^>]*>` says exactly what is allowed between the marks, cannot run past the closing one, and gives the engine less to try. Lazy does not mean the shortest match in the whole text. The match still begins at the first place where it can.

```python
import re

text = "<b>new</b> and <i>old</i>"
print(re.findall(r"<.*>", text))
print(re.findall(r"<.*?>", text))
print(re.findall(r"<[^>]*>", text))
```

Output:
```text
['<b>new</b> and <i>old</i>']
['<b>', '</b>', '<i>', '</i>']
['<b>', '</b>', '<i>', '</i>']
```

Question: Why is a negated class such as [^>]* often a better choice than a lazy .*? between two marks?
Answer: It states what may appear between the marks, so the match can never cross the closing one. That makes the intent clear and usually leaves the engine with fewer possibilities to try.

## Replacing text with captured parts
Search and replace can reuse captured text. In Python the replacement `\1` or `\g<name>` stands for a group, while JavaScript uses `$1` or `$<name>`. When the new text needs logic, pass a function that receives each match and returns the replacement. Use word boundaries, written `\b`, so you change whole words only. A boundary sits between a word character and a non-word character, or at the edge of the text. In JavaScript, `replace` with a pattern changes only the first match unless the pattern has the `g` flag.

```python
import re

print(re.sub(r"(\d{2})/(\d{2})/(\d{4})", r"\3-\2-\1", "due 09/04/2031"))
print(re.sub(r"\bcat\b", "dog", "cat catalog cat"))
print(re.sub(r"\d+", lambda m: str(int(m[0]) * 2), "3 pens, 10 cups"))
```

Output:
```text
due 2031-04-09
dog catalog dog
6 pens, 20 cups
```

Question: What does a word boundary match, and why is it useful in a rename?
Answer: It matches a position between a word character and a non-word character, or at the edge of the text, without using up any text. In a rename it stops you from changing longer words that only contain the name.

# Advanced

## Lookahead and lookbehind
A lookaround checks the text next to a position without making it part of the match. `(?=...)` requires something ahead, `(?!...)` forbids it, `(?<=...)` requires something behind, and `(?<!...)` forbids that. Use them when the context matters but should stay out of the result, or to apply several rules at one place. Two traps are common. Engines differ: Python needs a lookbehind of fixed length, and some engines have no lookarounds at all. And a negative lookahead after a repeat may give a match you did not expect, because the engine can give back a character and succeed on a shorter piece.

```python
import re

text = "12 kg, 30 cm, 7 kg"
print(re.findall(r"\d+(?= kg)", text))
print(re.findall(r"\d+(?! kg)", text))
print(re.findall(r"\b\d+\b(?! kg)", text))
```

Output:
```text
['12', '7']
['1', '30']
['30']
```

Question: In that example, why does \d+(?! kg) find the 1 from 12 kg?
Answer: The repeat first takes 12, but the lookahead fails because kg follows. The engine then gives back one digit, and after 1 the next text is 2, not a space and kg, so the check passes. Word boundaries stop the partial match.

## Catastrophic backtracking
Many engines, including those in Python, Java and JavaScript, work by backtracking: when a path fails, they go back and try another way. If a pattern can split the same text in many ways, the number of attempts can grow exponentially. The usual cause is a repeat inside a repeat, as in `(\d+,?)*`, where a run of digits can be divided between the loops in many ways. Matching text is fast, and the slowness appears only on a long value that almost matches. If users control that value, one request can block a server. This attack is called ReDoS.

Rewrite the pattern so there is only one way to match each character, limit the input length, or use an engine with a linear time guarantee. Python 3.11 and later also have atomic groups and possessive repeats, which do not give text back.

```python
import re

risky = re.compile(r"(\d+,?)*")
safe = re.compile(r"\d+(?:,\d+)*,?")
for text in ["1,22,333", "7,", "1,,2"]:
    print(text, bool(risky.fullmatch(text)), bool(safe.fullmatch(text)))
```

Output:
```text
1,22,333 True True
7, True True
1,,2 False False
```

Question: Why can a risky pattern pass every normal test and still freeze a server later?
Answer: When the text matches, the engine finds a path quickly. Only a long input that nearly matches forces it to try every way of splitting the text, and that number can grow exponentially with the length.

## Backtracking engines and linear engines
There are two main ways to run a regex. A backtracking engine tries one path at a time. That allows features such as backreferences, where `\1` must repeat the text a group captured, but the worst case can be exponential. An automaton engine follows all possible paths together and reads the text in time proportional to its length. Go's `regexp` package, Rust's `regex` crate and RE2 work this way, and they leave out backreferences and lookarounds. So a pattern that works in one language may be refused in another. Choose a linear engine when patterns or text come from users.

Also know when to stop. A classic regex cannot follow nesting of any depth, so parse HTML, JSON or source code with a real parser.

```python
import re

text = "it was the the best day of of all"
print(re.findall(r"\b(\w+) \1\b", text))
```

Output:
```text
['the', 'of']
```

Question: Why do some regex engines refuse backreferences, and what do users get in return?
Answer: Matching text that a group captured earlier does not fit the method of following all paths at once. By leaving it out, these engines can promise a running time proportional to the length of the text, which makes them safe for untrusted input.
