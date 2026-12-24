---
title: Patterns in code
level: intermediate
---

## The re module in Python
The same pattern can be used to test, to find, to split and to replace. Python has a function for each task, and choosing the wrong one is a frequent bug. This lesson puts them side by side.

### The functions

| Function | Returns | Use it to |
|---|---|---|
| `re.search(p, s)` | first match or `None` | find something anywhere |
| `re.match(p, s)` | match at the start or `None` | read the beginning |
| `re.fullmatch(p, s)` | match of the whole text or `None` | check a value |
| `re.findall(p, s)` | a list of texts or tuples | collect all matches |
| `re.finditer(p, s)` | match objects, one after the other | collect with positions and groups |
| `re.split(p, s)` | a list of parts | cut at a pattern |
| `re.sub(p, r, s)` | a new text | replace |

`re.match` is the one that misleads. It looks only at the start of the text, but it does not need the end to fit. So it is neither a search nor a check.

```python
import re

text = "error 404 on page 7"
print(re.match(r"\d+", text))
print(re.search(r"\d+", text).group())
print(re.match(r"error", text).group())
print(re.fullmatch(r"error", text))
```

Output:
```text
None
404
error
None
```

### The match object

A successful search gives a **match object**. It is always true in an `if`, and `None` is false. The usual form uses the assignment expression:

```python
import re

line = "2031-04-09 14:30 user=asha status=500"
if m := re.search(r"user=(?P<user>\w+) status=(?P<status>\d+)", line):
    print(m["user"], int(m["status"]))
    print(m.groupdict())
    print(m.span("user"), line[: m.start()].strip())
```

Output:
```text
asha 500
{'user': 'asha', 'status': '500'}
(22, 26) 2031-04-09 14:30
```

If you forget the `if` and nothing matches, `None.group()` raises `AttributeError: 'NoneType' object has no attribute 'group'`. This is probably the most common error with regex in Python. All groups are texts, so convert numbers yourself.

### Many matches

`finditer` gives match objects one by one and does not build a big list. Use it when you need positions, names of groups, or when the text is long:

```python
import re

text = "tea 250, milk 90, rice 120"
total = 0
for m in re.finditer(r"(?P<item>[a-z]+) (?P<price>\d+)", text):
    total += int(m["price"])
    print(m.start(), m["item"])
print(total)
```

Output:
```text
0 tea
9 milk
18 rice
460
```

Matches never overlap. After a match, the search goes on behind it. So `re.findall(r"aa", "aaaa")` gives two results and not three.

### Splitting

`str.split(",")` cuts at one fixed text. `re.split` cuts at a pattern:

```python
import re

print(re.split(r"\s*[,;]\s*", "tea , milk;rice"))
print(re.split(r"([+-])", "10+5-3"))
print(re.split(r"\s+", "  two words "))
print("  two words ".split())
```

Output:
```text
['tea', 'milk', 'rice']
['10', '+', '5', '-', '3']
['', 'two', 'words', '']
['two', 'words']
```

With a capturing group, the separators are kept in the list. A separator at the edge gives an empty text. For plain white space, `split()` without an argument is better.

### Compiled patterns

`re.compile` builds a pattern object once, and it has the same methods:

```python
import re

ORDER_ID = re.compile(r"\bORD-(\d{4})\b")
print(ORDER_ID.findall("ORD-1042, ORD-10423, ORD-0007"))
```

Output:
```text
['1042', '0007']
```

The functions of the module keep recently used patterns in a cache, so the gain in speed is small, except in a hot loop. The better reason to compile is the name: `ORDER_ID` says what it means, all patterns stand in one place, and a wrong pattern fails when the program starts.

A pattern for `str` works only on `str`. For bytes from a network or a file, write `rb"\d+"`, and all results are bytes.

### Exercise

From `"cpu=70;mem=512;disk=9"`, build a dictionary with whole numbers.

### Solution

```python
import re

text = "cpu=70;mem=512;disk=9"
data = {name: int(value) for name, value in re.findall(r"(\w+)=(\d+)", text)}
print(data)
```

Output:
```text
{'cpu': 70, 'mem': 512, 'disk': 9}
```

With two groups, `findall` returns pairs, and the comprehension takes them apart.

### Key points

- `search` finds anywhere, `match` only at the start, and `fullmatch` checks the whole text.
- Test for `None` before you use a match object.
- `finditer` gives positions and named groups, and `findall` gives texts.
- Matches do not overlap.

### Questions

Question: What is the difference between re.match and re.search?
Answer: Match tries the pattern only at the beginning of the text. Search tries every position and returns the first match. Neither needs to reach the end of the text. For that, there is fullmatch.

Question: Your code fails with NoneType has no attribute group. What happened?
Answer: The pattern did not match, so search returned None, and the code called group on it. Store the result, test it, and handle the case without a match.

Question: Should you always compile patterns for speed?
Answer: The module caches patterns, so for normal use the gain is small. I compile patterns that are used often, mainly to give them a name, to keep them in one place and to find mistakes at import time.

Question: How do you split a formula like 10+5-3 and keep the operators?
Answer: Use re.split with a capturing group around the operator, as in re.split(r"([+-])", text). The captured separators are then part of the result.

## Regular expressions in JavaScript
JavaScript has regex literals, and strings and regex objects both have methods for them. The overlap confuses people, and one of the flags changes the object itself. Learn a few forms and use them everywhere.

### Literals and flags

A literal stands between slashes, with **flags** after the second one: `/error \d+/gi`.

| Flag | Meaning |
|---|---|
| `g` | all matches, not only the first |
| `i` | ignore upper and lower case |
| `m` | `^` and `$` also match at line breaks |
| `s` | the dot also matches line breaks |
| `u` | full Unicode, needed for `\p{...}` |
| `v` | like `u`, with set operations in classes, newer |
| `y` | sticky: match only exactly at `lastIndex` |
| `d` | gives the positions of groups |

### Four forms that cover most work

```javascript
const text = "tea 250, milk 90";

console.log(/\d+/.test(text));

const first = text.match(/([a-z]+) (\d+)/);
console.log(first[0], first[1], first.index);

for (const m of text.matchAll(/(?<item>[a-z]+) (?<price>\d+)/g)) {
  console.log(m.groups.item, Number(m.groups.price));
}

console.log(text.replaceAll(/\d+/g, "?"));
```

Output:
```text
true
tea 250 tea 0
tea 250
milk 90
tea ?, milk ?
```

- `regex.test(text)` answers yes or no.
- `text.match(regex)` without `g` gives the first match with its groups, or `null`.
- `text.matchAll(regex)` gives every match with groups. It needs the flag `g`.
- `text.replace` and `text.replaceAll` return a new string. `replace` with a regex without `g` changes only the first match.

`text.match(regex)` **with** `g` returns only the whole matches, without groups, and `null` when there is none, not an empty list. Write `(text.match(/x/g) ?? []).length` to count.

Three more methods take a regex. `text.search(regex)` returns the position of the first match, or -1. `text.split(regex)` cuts the text, and groups in the pattern are kept in the result, as in Python. `regex.exec(text)` gives one match object like `match`. In older code you will see it in a `while` loop with the flag `g`, which is the form that `matchAll` has replaced.

### The trap of a stored regex with g

A regex object with `g` or `y` remembers where it stopped, in its property `lastIndex`. `test` and `exec` start there the next time:

```javascript
const digits = /\d+/g;
console.log(digits.test("a1"), digits.lastIndex);
console.log(digits.test("a1"), digits.lastIndex);

const values = ["a1", "b2", "c3"];
const safe = /\d+/;
const risky = /\d+/g;
console.log(values.filter((v) => safe.test(v)).length);
console.log(values.filter((v) => risky.test(v)).length);
```

Output:
```text
true 2
false 0
3
2
```

The same call gives true and then false. In the last line, one of three values is lost. The rule: **never use `g` with `test`.** For all matches, use `matchAll`, which works on a copy of the regex.

### Building a regex from a string

`new RegExp(source, flags)` builds a pattern at run time. Every backslash must be doubled in a normal string, and values from outside must be escaped:

```javascript
function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const input = "c++ (beta)";
const finder = new RegExp(escapeRegex(input), "i");
console.log(finder.source);
console.log(finder.test("Learn C++ (Beta) now"));
```

Output:
```text
c\+\+ \(beta\)
true
```

In the replacement, `$&` stands for the whole match. The newest engines have `RegExp.escape(text)` built in. `String.raw` avoids doubling: ``new RegExp(String.raw`\d{4}`)``.

### Differences from Python

| Topic | Python | JavaScript |
|---|---|---|
| named group | `(?P<n>...)` | `(?<n>...)` |
| in a replacement | `\1`, `\g<n>` | `$1`, `$<n>` |
| `$` without `m` | also before a final line break | only the real end |
| `\d`, `\w` | Unicode | basic Latin only |
| lookbehind | fixed length only | any length |
| comments in patterns | flag `re.VERBOSE` | none |
| group without a match | `None` | `undefined` |

JavaScript has no `fullmatch`, so anchor with `^(?:...)$`.

### Exercise

Write `parseQuery("a=1&b=two&a=3")` that returns a `Map` where each name has a list of values. Use `matchAll`. (In a real page, the class `URLSearchParams` does this job.)

### Solution

```javascript
function parseQuery(text) {
  const result = new Map();
  for (const [, name, value] of text.matchAll(/([^&=]+)=([^&]*)/g)) {
    result.set(name, [...(result.get(name) ?? []), value]);
  }
  return result;
}

console.log(parseQuery("a=1&b=two&a=3"));
```

Output:
```text
Map(2) { 'a' => [ '1', '3' ], 'b' => [ 'two' ] }
```

The first element of each match is the whole text, so the empty place before the comma skips it. `[^&]*` allows an empty value.

### Key points

- `test` answers yes or no, `match` gives the first, and `matchAll` gives all with groups.
- A regex with `g` or `y` keeps a position, so do not use it with `test`.
- `match` returns `null` when there is nothing, not an empty array.
- Escape values from outside before you pass them to `new RegExp`.

### Questions

Question: Why does regex.test return true and then false for the same text?
Answer: The regex has the flag g. After a match, it stores the position in lastIndex, and the next test starts there. When nothing more is found, the position goes back to 0. Remove g for tests, or create a new regex each time.

Question: What is the difference between match with the g flag and matchAll?
Answer: Match with g returns an array of the matched texts only. MatchAll returns an iterator of full match objects with groups and positions. If I need groups for each match, I use matchAll.

Question: text.replace(/a/, "b") changed only one letter. Why, and how do you change all?
Answer: Without the flag g, replace changes only the first match. Use /a/g, or replaceAll, which requires g when it gets a regex.

Question: How do you search for a text from an input field with a RegExp?
Answer: I escape all special characters first and then pass the result to new RegExp. Without this, a plus or a bracket breaks the pattern or changes its meaning. If I need no other regex feature, includes is enough.

## Greedy, lazy and exact repetition
You want the first HTML tag of a line, and the match contains the whole line. This happens to everybody. The reason is how quantifiers take text.

### Greedy takes all and gives back

By default, `*`, `+`, `?` and `{n,m}` are **greedy**. They take as many characters as they can. Then the rest of the pattern is tried. If it does not fit, the quantifier gives back one character, and the engine tries again. This giving back is called **backtracking**.

```python
import re

text = "<b>new</b> and <i>old</i>"
print(re.findall(r"<.*>", text))
print(re.findall(r"<.*?>", text))
print(re.findall(r"<[^<>]*>", text))
```

Output:
```text
['<b>new</b> and <i>old</i>']
['<b>', '</b>', '<i>', '</i>']
['<b>', '</b>', '<i>', '</i>']
```

In the first line, `.*` ran to the end of the text and gave back one character, the last `>`. That was enough, so the match is as long as possible.

### Lazy takes little and asks for more

A `?` after a quantifier makes it **lazy**: `*?`, `+?`, `??`, `{2,5}?`. It takes as little as possible, tries the rest, and takes one more character only when the rest fails. In the second line, this gives the single tags.

Lazy does **not** mean "the shortest match in the text". The match still begins at the first possible place:

```python
import re

text = "start a start b end"
print(re.search(r"start.*?end", text).group())
print(re.search(r"start(?:(?!start).)*end", text).group())
```

Output:
```text
start a start b end
start b end
```

The lazy pattern begins at the first `start`, because a match is possible from there. The second pattern forbids another `start` on the way. `(?!start)` is a lookahead, which the next chapter explains.

### Say what may stand between

The third pattern in the first example is often the best. `[^<>]*` says exactly what is allowed between the brackets: everything except brackets. It cannot run too far, so there is nothing to give back.

| Pattern | Reads | Problem |
|---|---|---|
| `".*"` | from the first quote to the last | too long |
| `".*?"` | to the next quote that fits the rest | can cross a quote when the rest fails |
| `"[^"]*"` | to the next quote, never over it | none |

The difference between the second and the third shows up when something follows:

```python
import re

text = 'a="1" b="2" end'
print(re.search(r'".*?" end', text).group())
print(re.search(r'"[^"]*" end', text).group())
```

Output:
```text
"1" b="2" end
"2" end
```

The lazy version crossed two quotes, because the rest `end` did not fit earlier. The class cannot do that. So a **negated class** is both clearer and safer.

### Texts with escaped quotes

In program code, `"He said \"yes\""` has quotes inside that do not end the text. The standard pattern allows two things between the quotes: a normal character, or a backslash with any character after it.

```python
import re

code = r'print("He said \"yes\"", "ok")'
print(re.findall(r'"(?:[^"\\]|\\.)*"', code))
```

Output:
```text
['"He said \\"yes\\""', '"ok"']
```

The two alternatives cannot start with the same character. This is a property that you want in every repeated choice, and the lesson on performance explains why. (Python shows each backslash twice in a list.)

### Greedy in the middle

Greedy matching is useful when you want the **last** of something. `(.*)/(.*)` splits a path at the last slash, because the first group takes as much as it can:

```javascript
const path = "/var/log/app/error.log";
console.log(path.match(/(.*)\/(.*)/).slice(1));
console.log(path.match(/(.*?)\/(.*)/).slice(1));
```

Output:
```text
[ '/var/log/app', 'error.log' ]
[ '', 'var/log/app/error.log' ]
```

### Exercise

From `"[a] text [b] more"`, take the contents of the brackets without the brackets. Then explain what `\[(.*)\]` would return.

### Solution

```python
import re

text = "[a] text [b] more"
print(re.findall(r"\[([^\]]*)\]", text))
print(re.findall(r"\[(.*)\]", text))
```

Output:
```text
['a', 'b']
['a] text [b']
```

The greedy version runs to the last closing bracket. `[^\]]` is any character except a closing bracket.

### Key points

- Greedy quantifiers take all they can and give back only what the rest needs.
- Lazy quantifiers take as little as they can, but the match still begins as early as possible.
- A negated class such as `[^"]*` is usually better than `.*?`.
- Greedy matching finds the last separator, and lazy matching the first.

### Questions

Question: What is the difference between greedy and lazy quantifiers?
Answer: A greedy one takes as many characters as possible and gives some back if the rest of the pattern does not fit. A lazy one takes as few as possible and extends when needed. Both can match the same texts, but they prefer different lengths.

Question: Why is "[^"]*" often better than ".*?" for text in quotes?
Answer: The class can never pass over a quote, whatever follows in the pattern. The lazy version stops at the first quote only if the rest fits there, and otherwise it runs on. The class also leaves the engine fewer ways to try.

Question: Does a lazy quantifier find the shortest match in the text?
Answer: No. The engine starts at the first position where any match is possible, and from there it takes as little as it can. A shorter match that starts later is not considered.

Question: How do you get the file name after the last slash with a regex?
Answer: With a greedy group before the slash, as in (.*)/(.*), the second group is the part after the last slash. Or match [^/]*$ directly. In real code, a path function of the language is better.

## Replacing text with captured parts
Search and replace is where regex saves the most time: dates in another order, renamed functions, cleaned phone numbers. The replacement can contain parts of the match, and it can even be calculated.

### Using groups in the new text

```python
import re

print(re.sub(r"(\d{2})/(\d{2})/(\d{4})", r"\3-\2-\1", "due 09/04/2031"))
print(re.sub(r"(?P<first>\w+) (?P<last>\w+)", r"\g<last>, \g<first>", "Asha Rao"))
print(re.sub(r"(\d+)", r"\g<1>0", "7 and 12"))
```

Output:
```text
due 2031-04-09
Rao, Asha
70 and 120
```

The third line shows why `\g<1>` exists. `\10` would mean group 10. The replacement is a raw string too.

In JavaScript, the replacement uses the dollar sign:

| Meaning | Python | JavaScript |
|---|---|---|
| group 1 | `\1` or `\g<1>` | `$1` |
| named group | `\g<name>` | `$<name>` |
| whole match | `\g<0>` | `$&` |
| a real sign | `\\` | `$$` |

```javascript
console.log("09/04/2031".replace(/(\d+)\/(\d+)\/(\d+)/, "$3-$2-$1"));
console.log("price 5".replace(/\d+/, "$$$&"));
```

Output:
```text
2031-04-09
price $5
```

If the replacement comes from a user, a `$` or a backslash in it gets a meaning. Use a function, whose result is taken as it is.

### A function as the replacement

When the new text needs logic, pass a function. It gets each match and returns the text:

```python
import re


def discount(match):
    return str(int(match["price"]) * 9 // 10)


print(re.sub(r"(?P<price>\d+)", discount, "tea 250, milk 90"))

names = {"IN": "India", "DE": "Germany"}
print(re.sub(r"\b[A-Z]{2}\b", lambda m: names.get(m[0], m[0]), "IN, DE and FR"))
```

Output:
```text
tea 225, milk 81
India, Germany and FR
```

```javascript
const css = "background-color and border-top-width";
const camel = css.replace(/-([a-z])/g, (whole, letter) => letter.toUpperCase());
console.log(camel);
```

Output:
```text
backgroundColor and borderTopWidth
```

In JavaScript, the function gets the whole match, then each group, then the position and the text. A dictionary with one function replaces many separate `replace` calls. It is also more correct. If you first change A to B and then B to A, everything ends as A. One pass with a function does both at the same time.

### Counting and limiting

`re.subn` returns the new text and the number of changes. `re.sub(..., count=1)` changes only the first match.

```python
import re

text, changes = re.subn(r"[ \t]+$", "", "a  \nb\nc\t", flags=re.MULTILINE)
print(repr(text), changes)
print(re.sub(r"\s+", " ", "  too   many \n spaces ").strip())
```

Output:
```text
'a\nb\nc' 2
too many spaces
```

Pass `count` and `flags` by name. `re.sub(p, r, s, re.IGNORECASE)` is a classic mistake: the fourth place is `count`, so the flag is read as "at most 2 changes" and case is not ignored. Newer versions warn about this.

### Whole words only

When you rename something in code, protect it with boundaries: `\bcount\b` does not change `counter` or `account`. It still changes the word inside texts and comments. For renaming in program code, the tool of your editor that understands the language is better.

### Replacing in many files

The command `sed` uses the same idea on files:

```bash
sed -E 's/([0-9]{2})\/([0-9]{2})\/([0-9]{4})/\3-\2-\1/g' <<'END'
paid 09/04/2031, sent 11/04/2031
END
```

Output:
```text
paid 2031-04-09, sent 2031-04-11
```

`-E` turns on the modern syntax, and `g` at the end means all matches in a line. Look at the result first. Only then use `-i`, which changes the files, and only when they are in version control.

### Exercise

Write a Python function `mask(text)` that hides all digits of a card number except the last four. Numbers have 13 to 16 digits without spaces: `"card 4000123412341234 ok"` becomes `"card ************1234 ok"`.

### Solution

```python
import re


def mask(text):
    return re.sub(
        r"\b(\d{9,12})(\d{4})\b",
        lambda m: "*" * len(m[1]) + m[2],
        text,
    )


print(mask("card 4000123412341234 ok, order 12345"))
```

Output:
```text
card ************1234 ok, order 12345
```

The first group has as many digits as remain before the last four. The boundaries keep the function away from longer numbers and from the short order number.

### Key points

- Python uses `\1` and `\g<name>` in replacements, and JavaScript uses `$1` and `$<name>`.
- A function as the replacement can calculate or look up the new text.
- Do several exchanges in one pass, so that one does not change the result of another.
- Pass `flags` and `count` by name in Python.

### Questions

Question: How do you change 09/04/2031 to 2031-04-09 with a regex?
Answer: Capture the three numbers in groups and write them in a new order: re.sub(r"(\d{2})/(\d{2})/(\d{4})", r"\3-\2-\1", text). In JavaScript the replacement is "$3-$2-$1".

Question: Why use \g<1>0 in a Python replacement?
Answer: It means group 1 followed by the character 0. Written as \10, Python would read it as group number 10 and report an error for an invalid group.

Question: You must swap the words yes and no in a text. Why do two replace calls fail?
Answer: The first call turns every yes into no, and the second then turns all of them into yes. One pass with the pattern \b(yes|no)\b and a function or dictionary changes each word once.

Question: re.sub(pattern, new, text, re.IGNORECASE) does not ignore case. Why?
Answer: The fourth parameter is count, not flags. The flag is a number, so it only limits how many changes are made. Write flags=re.IGNORECASE.

## Flags, multiple lines and Unicode
A pattern works on one line and fails on a file. Another finds "ERROR" and not "error". Before you change the pattern, look at the flags.

### The common flags

| Meaning | Python | JavaScript | Inside a pattern |
|---|---|---|---|
| ignore case | `re.IGNORECASE`, `re.I` | `i` | `(?i)` |
| `^` and `$` at each line | `re.MULTILINE`, `re.M` | `m` | `(?m)` |
| dot matches line breaks | `re.DOTALL`, `re.S` | `s` | `(?s)` |
| spaces and comments in the pattern | `re.VERBOSE`, `re.X` | not available | `(?x)` |
| only basic Latin for `\w`, `\d` | `re.ASCII`, `re.A` | the default | `(?a)` |

In Python, you join flags with a bar: `re.I | re.M`. A flag inside the pattern stands at its very start. `(?i:abc)` sets it for one group only.

### Two flags that are often mixed up

`MULTILINE` changes `^` and `$`. `DOTALL` changes the dot. They have nothing to do with each other.

```python
import re

log = "INFO start\nERROR disk\nfull\nINFO end"
print(re.findall(r"^\w+", log))
print(re.findall(r"^\w+", log, flags=re.M))
print(re.search(r"ERROR.*INFO", log))
print(re.search(r"ERROR.*INFO", log, flags=re.S).group())
```

Output:
```text
['INFO']
['INFO', 'ERROR', 'full', 'INFO']
None
ERROR disk
full
INFO
```

By default, the dot stops at a line break, so the third search finds nothing. When a text has Windows line ends, `\r\n`, the `\r` stays before the `$`. Use `\r?$` or clean the text first.

### Patterns that explain themselves

In verbose mode, spaces and line breaks in the pattern are ignored, and `#` starts a comment. A long pattern becomes readable:

```python
import re

LINE = re.compile(
    r"""
    (?P<day>\d{4}-\d{2}-\d{2}) \s+   # 2031-04-09
    (?P<level>INFO|WARN|ERROR) \s+   # level
    (?P<text>.+)                     # the rest of the line
    """,
    re.VERBOSE,
)
m = LINE.fullmatch("2031-04-09 WARN disk 90% full")
print(m["level"], "|", m["text"])
```

Output:
```text
WARN | disk 90% full
```

A real space must now be written as `\s`, `[ ]` or `\ `, and a real `#` as `\#`. JavaScript has no such mode, but you can join named parts: `new RegExp(day.source + "\\s+" + level.source)`.

### Letters of all languages

Text is more than A to Z. `[A-Za-z]+` cuts `José` and finds nothing in `दिल्ली`. In JavaScript, use the flag `u` and **Unicode properties**:

```javascript
const text = "José paid 5 €, Ångström 7";
console.log(text.match(/[A-Za-z]+/g));
console.log(text.match(/\p{L}+/gu));
console.log(text.match(/\p{Sc}/gu));
const sign = "𝒳ok";
console.log(sign.length, [...sign].length);
console.log(/^.ok$/.test(sign), /^.ok$/u.test(sign));
```

Output:
```text
[ 'Jos', 'paid', 'ngstr', 'm' ]
[ 'José', 'paid', 'Ångström' ]
[ '€' ]
4 3
false true
```

`\p{L}` is a letter, `\p{Lu}` a capital letter, `\p{N}` a number, `\p{M}` a mark such as a vowel sign, `\p{Sc}` a currency sign. The last lines show the second effect of `u`. Characters with a high code, such as this mathematical letter, are stored as two units. Without `u`, the dot matches only one half of them.

Python's `re` has no `\p{...}`. There, `[^\W\d_]` is a trick for "a letter of any script": not a non-word character, not a digit, not an underscore. The third-party module `regex` supports the properties.

### One letter, two forms

`é` can be stored as one character or as `e` plus an accent mark. They look the same and do not match each other. **Normalize** the text and the search word before you compare them:

```python
import re
import unicodedata

word = "cafe\u0301"
print(len(word), bool(re.fullmatch("caf\u00e9", word)))
fixed = unicodedata.normalize("NFC", word)
print(len(fixed), bool(re.fullmatch("caf\u00e9", fixed)))
```

Output:
```text
5 False
4 True
```

In JavaScript, the method is `text.normalize("NFC")`.

### Exercise

A file has comments that begin with `#`, also with spaces before. Remove all comment lines, including their line breaks, from this text: `"a=1\n# note\n  # more\nb=2\n"`.

### Solution

```python
import re

text = "a=1\n# note\n  # more\nb=2\n"
print(repr(re.sub(r"^[ \t]*#.*\n?", "", text, flags=re.M)))
```

Output:
```text
'a=1\nb=2\n'
```

`^` needs the flag `M` to match at each line. `[ \t]*` is safer than `\s*` here, because `\s` also matches line breaks and could run over empty lines. The dot stops at the end of the line by itself.

### Key points

- `m` changes the anchors, and `s` changes the dot.
- Verbose mode allows spaces and comments in a Python pattern.
- Use `\p{L}` with the flag `u` in JavaScript for letters of all scripts.
- Normalize text before you match letters with accents.

### Questions

Question: What is the difference between the multiline flag and the dotall flag?
Answer: Multiline makes ^ and $ match at every line start and end. Dotall lets the dot match line breaks. A pattern that should cross lines with .* needs dotall, and a pattern that should look at each line needs multiline.

Question: Your pattern [a-z]+ fails for names with accents. What do you do?
Answer: In JavaScript, I use \p{L} with the u flag. In Python, \w already covers letters of all scripts, and [^\W\d_] excludes digits and the underscore. I also normalize the text, since an accent can be stored in two ways.

Question: How do you make a long pattern maintainable?
Answer: In Python, I use the verbose flag, write one part on each line with a comment, and give names to the groups. In JavaScript, I build it from small named parts. In both, a list of tests with matching and non-matching examples stands next to it.

Question: A pattern with $ works on Linux files and fails on files from Windows. Why?
Answer: Windows lines end with \r\n. The \r is a normal character before the line end, so text$ does not fit. Allow \r? before the dollar sign, or convert the line ends first.
