---
title: Interview preparation
level: advanced
---

## Regex questions in interviews
Regex appears in interviews in three forms: explain this pattern, write one for a task, and find out why this one is wrong or slow. Nobody expects that you know each symbol. They watch whether you ask for examples, test the borders and know when to use something else.

### How to work aloud

1. **Ask for examples** that must match and that must not. "Can there be spaces? Is an empty value allowed? The whole text or a part of it?"
2. **Say the shape in words** before you write symbols.
3. **Write it in pieces** and read it back.
4. **Test it aloud** with one good value, one that is nearly right, and the empty text.
5. **Name the limits**: what it does not check, and whether a parser or a plain text function would be better.

### Explaining a pattern

Take `^(?!.*\.\.)[\w.-]+\.(?:csv|json)$`. A good explanation goes from left to right:

"From the start. There must not be two dots in a row anywhere ahead. Then one or more letters, digits, underscores, dots or dashes. Then a real dot and one of two endings, and the end of the text. So it accepts simple file names such as `a-1.csv` and refuses `../a.csv`, `a..csv` and names with a slash. In Python, I would use fullmatch, since the dollar sign allows a line break at the end."

```python
import re

NAME = re.compile(r"^(?!.*\.\.)[\w.-]+\.(?:csv|json)$")
for text in ["a-1.csv", "a..csv", "../a.csv", "a.csv.exe", "a.csv\n", ".csv"]:
    print(repr(text), bool(NAME.search(text)))
```

Output:
```text
'a-1.csv' True
'a..csv' False
'../a.csv' False
'a.csv.exe' False
'a.csv\n' True
'.csv' False
```

The result for `a.csv\n` proves the remark about the dollar sign. Mention such a case before the interviewer does.

### Find the mistake

| Pattern and purpose | What is wrong | Better |
|---|---|---|
| `[0-9]{4}` to check a PIN | finds 4 digits in a longer text | `^[0-9]{4}$` or `fullmatch` |
| `www.example.com` | dots match any character | `www\.example\.com` |
| `^yes\|no$` | starts with yes, or ends with no | `^(?:yes\|no)$` |
| `<.+>` for one tag | greedy, runs to the last bracket | `<[^<>]+>` |
| `[A-z]+` for letters | includes six other characters | `[A-Za-z]+` |
| `(\w+)*@` | repeat in a repeat, may hang | `\w+@` |
| `"/\d+/g"` with `test` | keeps a position between calls | without `g` |

A check for a redirect address shows how small mistakes become security holes. `^https://shop\.example\.com` accepts `https://shop.example.com.evil.example`, because nothing fixes the end of the host name. Write `^https://shop\.example\.com(?:[/?#]|$)`, or better, parse the address with a URL library and compare the host.

### Small tasks to practice

Write each in less than two minutes, then compare.

| Task | One solution |
|---|---|
| spaces at the start and the end | `^\s+\|\s+$` |
| a word that occurs twice in a row | `\b(\w+)\s+\1\b` |
| whole number without leading zeros | `0\|[1-9]\d*` with a full match |
| last part of a path | `[^/]+$` |
| lines without `#` at the start | `^(?!#).+$` with the flag `m` |
| text between single quotes | `'([^']*)'` |
| empty lines | `^\s*$` with the flag `m` |
| a number not followed by `%` | `\b\d+\b(?!%)` |

### Tricky cases to know

- `.` does not match a line break, unless a flag says so.
- `\b` depends on `\w`, so `C++` has no boundary after the last plus when a space follows.
- `x*` matches the empty text, so a replace with it puts something at every place: in Python, `re.sub("x*", "-", "abc")` gives `-a-b-c-`.
- `findall` with a group returns the group, not the match.
- `(a|b)+` keeps only the last letter in its group.
- A class matches one character, and `[cat]` is not the word.
- Without a match, Python gives `None` and JavaScript gives `null`, and the next access fails.

### Key points

- Ask for examples first, and test with values that are nearly right.
- Check four things in each pattern: escaped dots, anchors, the range of `|`, greedy parts.
- Speak about running time when input comes from outside.
- Say when a parser or a string method is the better tool.

### Questions

Question: Write a pattern for a price such as 5, 5.90 or 1,250.00, and say what you would ask first.
Answer: I ask whether the comma is required for thousands, how many decimals are allowed and whether a currency sign can appear. With commas required and exactly two decimals optional, it is \d{1,3}(?:,\d{3})*(?:\.\d{2})? with a full match. This accepts 1,250.00 and refuses 1250 and 1,25. If both forms are allowed, I add \d+ as an alternative.

Question: A pattern takes 20 seconds for a text of 35 characters. How do you proceed?
Answer: That smells like exponential backtracking. I look for a repeat inside a repeat, or alternatives that can match the same text, with something after them that fails. I rewrite it so that each text can be divided in only one way, for example item, then separator plus item. As a first aid, I limit the input length, and I add the slow text as a test with a time limit.

Question: When do you decide against a regex?
Answer: When a fixed text, prefix or suffix is enough, when the structure is nested as in HTML or JSON, or when a library exists, as for dates, addresses and CSV. Also when only two lines of plain code would be easier for the team to read. A regex is good for flat text with a clear shape.

Question: How would you take over a file with 60 undocumented patterns?
Answer: I give each pattern a name and find out where it is used. From real data, I collect examples that match and that do not, and write them as tests before I change anything. Then I look for missing anchors, unescaped dots and dangerous repeats. Long ones are split into named parts or written in verbose mode with comments.

Question: Why does the same pattern give different results in Python and JavaScript?
Answer: Python's \d and \w know all scripts, and JavaScript's only basic Latin. The dollar sign in Python also matches before a last line break. Named groups and lookbehinds are written or limited differently. And a JavaScript regex with g remembers its position between calls.

Question: Extract all numbers with their unit from "5 kg, 300g and 2.5 l". How do you do it?
Answer: One pattern with two groups: (\d+(?:\.\d+)?)\s*(kg|g|l)\b. The number has an optional decimal part, the space is optional, and the boundary makes sure that the unit ends there. The result is a list of pairs, and code converts them to one unit. I put kg before g for clarity, although here the order does not matter.

Question: What does (?=.*\d)(?=.*[a-z]).{8,} check, and how would you improve the design?
Answer: Two lookaheads demand a digit and a small letter somewhere, and then at least eight characters must follow. With a full match, it works as a password rule. In an application, I would write separate checks to give exact messages, prefer a longer minimum length, and compare with a list of known bad passwords.

Question: A colleague removes comments from code with re.sub("#.*", "", text). What can go wrong?
Answer: A # inside a string is not a comment, so the pattern destroys values such as "#fff". A regex that only sees characters cannot know in which context it is. A tokenizer that reads strings as whole pieces solves it, and for Python code there is the tokenize module.
