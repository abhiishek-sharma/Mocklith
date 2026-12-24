---
title: In depth
level: advanced
---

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

### Key points

- The repeat first takes 12, but the lookahead fails because kg follows.

### Questions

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

### Key points

- When the text matches, the engine finds a path quickly.

### Questions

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

### Key points

- Matching text that a group captured earlier does not fit the method of following all paths at once.

### Questions

Question: Why do some regex engines refuse backreferences, and what do users get in return?
Answer: Matching text that a group captured earlier does not fit the method of following all paths at once. By leaving it out, these engines can promise a running time proportional to the length of the text, which makes them safe for untrusted input.
