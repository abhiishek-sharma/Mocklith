---
title: Going further
level: intermediate
---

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

### Key points

- Alternation covers the whole pattern on each side of the bar.

### Questions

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

### Key points

- It states what may appear between the marks, so the match can never cross the closing one.

### Questions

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

### Key points

- It matches a position between a word character and a non-word character, or at the edge of the text, without using up any text.

### Questions

Question: What does a word boundary match, and why is it useful in a rename?
Answer: It matches a position between a word character and a non-word character, or at the edge of the text, without using up any text. In a rename it stops you from changing longer words that only contain the name.
