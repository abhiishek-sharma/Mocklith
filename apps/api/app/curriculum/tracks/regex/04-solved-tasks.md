---
title: Solved tasks and a project
level: advanced
---

## Solved tasks: checking input
You know the pieces. Now you need the practice of putting them together. This lesson solves typical validation tasks. Cover each solution first and try it yourself.

### A method that works each time

1. Write down five texts that must pass and five that must fail. Include the empty text, extra spaces, a line break at the end, and a value that is almost right.
2. Describe the text in words, piece by piece.
3. Translate each piece.
4. Run the list. When a new wrong value shows up later, add it to the list.

In Python, a small helper is enough:

```python
import re


def check(pattern, good, bad):
    regex = re.compile(pattern)
    wrong = [t for t in good if not regex.fullmatch(t)]
    wrong += [t for t in bad if regex.fullmatch(t)]
    return wrong or "ok"


print("number", check(
    r"[+-]?(?:0|[1-9]\d*)(?:\.\d+)?",
    good=["0", "42", "-3.50", "+7", "0.5"],
    bad=["", "007", "1.", ".5", "1,5", "4 2", "42\n"],
))
print("time", check(
    r"(?:[01]\d|2[0-3]):[0-5]\d",
    good=["00:00", "09:30", "23:59"],
    bad=["24:00", "9:30", "12:60", "12:30:00"],
))
print("username", check(
    r"[a-z](?:[a-z0-9]|_(?!_)){2,19}",
    good=["asha", "ben_07", "a1b"],
    bad=["ab", "7up", "a__b", "Asha", "x" * 21],
))
```

Output:
```text
number ok
time ok
username ok
```

**The number**: an optional sign, then either a single zero or a digit from 1 to 9 followed by more, then an optional part with a point and at least one digit. The choice `0|[1-9]\d*` keeps out `007`.

**The time**: hours from 00 to 19, or from 20 to 23. The group is needed, because the bar would otherwise split the whole pattern.

**The username**: a letter first, then 2 to 19 more characters. An underscore is allowed only when no second one follows. The total length of 3 to 20 comes from 1 plus `{2,19}`.

### Dates: shape by regex, meaning by code

`\d{4}-\d{2}-\d{2}` accepts February 31. A pattern that knows the length of each month and leap years can be written, but nobody can read it. Let the regex check the shape, and let the date library decide:

```javascript
function isDate(text) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text);
}

for (const text of ["2031-04-09", "2031-02-29", "2031-13-01", "31-04-09"]) {
  console.log(text, isDate(text));
}
```

Output:
```text
2031-04-09 true
2031-02-29 false
2031-13-01 false
31-04-09 false
```

JavaScript turns February 29 into March 1 in a year without that day. Writing the date back and comparing it finds this.

### Email addresses

The full rules for addresses are long and strange, and a correct-looking address may still not exist. So check only what helps against typing errors, and then send a mail with a link:

```python
import re

EMAIL = re.compile(r"[^@\s]+@[^@\s.]+(?:\.[^@\s.]+)+")
samples = [
    "asha@example.com", "a.b+c@mail.example.org", "asha@example",
    "a b@example.com", "a@@example.com",
]
for text in samples:
    print(text, bool(EMAIL.fullmatch(text)))
```

Output:
```text
asha@example.com True
a.b+c@mail.example.org True
asha@example False
a b@example.com False
a@@example.com False
```

In words: something without `@` and spaces, one `@`, a name, and at least one more part after a dot. A strict pattern that you copy from somewhere usually refuses valid addresses, such as those with a plus sign.

### Addresses of machines

An IPv4 address has four numbers from 0 to 255. The number range needs alternatives:

```python
import re

BYTE = r"(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)"
IPV4 = re.compile(rf"{BYTE}(?:\.{BYTE}){{3}}")
for text in ["192.0.2.1", "255.255.255.255", "256.1.1.1", "1.2.3", "01.2.3.4"]:
    print(text, bool(IPV4.fullmatch(text)))
```

Output:
```text
192.0.2.1 True
255.255.255.255 True
256.1.1.1 False
1.2.3 False
01.2.3.4 False
```

The piece for one number has a name, so the whole stays readable. In an f-string, `{3}` is written `{{3}}`. In real Python code, `ipaddress.ip_address(text)` does this job and knows IPv6 too.

### Where to check

A check in the browser helps the user. It protects nothing, because anyone can send a request without your page. The server must check again. And a check of the shape does not replace safe output and SQL parameters: a name may contain a quote.

### Exercise

A version number has three whole numbers with dots, no leading zeros, and optionally a dash with letters, digits and dots: `1.0.0`, `2.10.3-beta.1`. Refused are `1.0`, `01.0.0`, `1.0.0-`.

### Solution

```python
import re

NUMBER = r"(?:0|[1-9]\d*)"
WORD = r"[A-Za-z0-9]+"
VERSION = re.compile(
    rf"{NUMBER}(?:\.{NUMBER}){{2}}(?:-{WORD}(?:\.{WORD})*)?"
)
for text in ["1.0.0", "2.10.3-beta.1", "1.0", "01.0.0", "1.0.0-"]:
    print(text, bool(VERSION.fullmatch(text)))
```

Output:
```text
1.0.0 True
2.10.3-beta.1 True
1.0 False
01.0.0 False
1.0.0- False
```

The part after the dash is a list with the safe form "item, then separator plus item".

### Exercise

Check a hexadecimal color in JavaScript: `#` with 3 or 6 digits, upper or lower case. `#ffff` must fail.

### Solution

```javascript
const color = /^#(?:[0-9a-f]{3}){1,2}$/i;
console.log(["#fff", "#A0B1C2", "#ffff", "fff"].map((c) => color.test(c)));
```

Output:
```text
[ true, true, false, false ]
```

One group of three digits, once or twice, gives exactly 3 or 6.

### Key points

- Write lists of good and bad values before the pattern.
- Regex checks the shape. Dates, ranges and existence belong to code.
- Give repeated pieces a name and build the pattern from them.
- Check on the server again, whatever the browser did.

### Questions

Question: Would you validate a date completely with a regex?
Answer: No. I check the shape, such as four, two and two digits, and pass the value to the date library. Rules such as leap years make the pattern unreadable, and the library already knows them.

Question: How do you validate an email address?
Answer: With a simple pattern that catches typing errors: something, one @, and a domain with a dot. Then I send a mail with a confirmation link, because only that proves that the address exists and belongs to the user. Strict patterns often refuse valid addresses.

Question: Why is a list of values that must fail so important?
Answer: Most wrong patterns accept too much, for example because of a missing anchor or an unescaped dot. Tests with good values never show that. Almost right values, empty texts and extra line breaks do.

Question: The form checks the input with a regex in the browser. Is the server safe?
Answer: No. Anyone can send a request directly, without the form. The server must validate again, and it must still use SQL parameters and escape output, because valid text can contain quotes or angle brackets.

## Solved tasks: extracting and cleaning text
Here the text is given, usually messy, and you want data out of it. The tasks come from daily work: logs, lists, names, exports.

### Counting errors in a log

```python
import re
from collections import Counter

log = """\
10.0.0.5 - "GET /cart" 200 31ms
10.0.0.7 - "POST /pay" 500 1204ms
broken line
10.0.0.5 - "GET /cart" 500 88ms
"""
LINE = re.compile(
    r'(?P<ip>\S+) - "(?P<method>[A-Z]+) (?P<path>[^"]+)" '
    r"(?P<status>\d{3}) (?P<ms>\d+)ms"
)
errors, skipped = Counter(), 0
for line in log.splitlines():
    if m := LINE.fullmatch(line):
        if m["status"].startswith("5"):
            errors[m["path"]] += 1
    else:
        skipped += 1
print(dict(errors), "skipped", skipped)
```

Output:
```text
{'/pay': 1, '/cart': 1} skipped 1
```

Count the lines that do not fit. If the format of the log changes, this number goes up, and you notice it. A program that silently ignores such lines reports "no errors" while the service is failing.

### Durations such as 1h 20m

Each part is optional, but one must be there:

```python
import re

DURATION = re.compile(r"(?=.)(?:(\d+)h)?\s*(?:(\d+)m)?\s*(?:(\d+)s)?")


def seconds(text):
    m = DURATION.fullmatch(text.strip())
    if not m:
        raise ValueError(text)
    hours, minutes, secs = (int(part or 0) for part in m.groups())
    return hours * 3600 + minutes * 60 + secs


print(seconds("1h 20m"), seconds("45s"), seconds("2h5s"))
```

Output:
```text
4800 45 7205
```

`(?=.)` demands at least one character, because otherwise the empty text would match. A missing part is `None`, and `part or 0` turns it into 0.

### Changing the style of names

```javascript
const toSnake = (name) =>
  name
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1_$2")
    .toLowerCase();

console.log(["userName", "parseHTTPResponse", "id2Value"].map(toSnake));
```

Output:
```text
[ 'user_name', 'parse_http_response', 'id2_value' ]
```

The first step cuts between a small and a capital letter. The second handles short forms in capitals: the last capital before a small letter begins a new word, so `HTTPResponse` is cut before `Response`.

### Filling a template

```python
import re


def fill(template, values):
    def lookup(match):
        name = match["name"]
        if name not in values:
            raise KeyError(f"no value for {name}")
        return str(values[name])

    return re.sub(r"\{\{\s*(?P<name>\w+)\s*\}\}", lookup, template)


print(fill("Dear {{ name }}, you owe {{amount}}.", {"name": "Asha", "amount": 250}))
```

Output:
```text
Dear Asha, you owe 250.
```

The function reports unknown names and does not leave them in the text. If the result is HTML, the values must be escaped, which a real template library does for you.

### Splitting a line with quoted parts

In `tea,"red, big",9`, a comma inside quotes does not separate. `split(",")` is wrong here. This pattern reads one field at a time:

```python
import csv
import re

line = 'tea,"red, big",9,"say ""hi"""'
FIELD = re.compile(r'(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))')
fields = [
    m[2] if m[1] is None else m[1].replace('""', '"') for m in FIELD.finditer(line)
]
print(fields)
print(next(csv.reader([line])) == fields)
```

Output:
```text
['tea', 'red, big', '9', 'say "hi"']
True
```

It is a good exercise, and the last line shows the better answer: the module `csv` does it, and it also handles line breaks inside quotes. Use the library when there is one.

### Lines that repeat

```python
import re

text = "a\nb\nb\nb\nc\nc\n"
print(re.sub(r"^(.*)\n(?:\1\n)+", r"\1\n", text, flags=re.M).split())
```

Output:
```text
['a', 'b', 'c']
```

The backreference demands the same line again. It works only for neighbors. For repeats anywhere, use a set in code.

### When the text is HTML

Regex can take a simple thing from a page that you know, for a one-time job. It cannot read HTML in general: tags nest, attributes come in any order, and comments and scripts contain things that look like tags. The same is true for JSON, XML and program code. Use a parser, and use regex only on the text that the parser gives you.

### Exercise

From `"Meet @asha and @ben_7, mail x@example.com"`, take the names after `@`, but not the one in the mail address.

### Solution

```python
import re

text = "Meet @asha and @ben_7, mail x@example.com"
print(re.findall(r"(?<!\w)@(\w+)", text))
```

Output:
```text
['asha', 'ben_7']
```

The negative lookbehind says that no word character may stand before the `@`. At the start of the text, it is true as well.

### Exercise

Phone numbers were typed in many ways: `"(0) 98-765 43210"`, `"098.765.43210"`. Remove everything except digits in JavaScript, and format the result as `098-765-43210`. Return `null` if there are not exactly 11 digits.

### Solution

```javascript
function formatPhone(text) {
  const digits = text.replace(/\D/g, "");
  if (digits.length !== 11) return null;
  return digits.replace(/^(\d{3})(\d{3})(\d{5})$/, "$1-$2-$3");
}

console.log(formatPhone("(0) 98-765 43210"));
console.log(formatPhone("098.765.43210"));
console.log(formatPhone("12345"));
```

Output:
```text
098-765-43210
098-765-43210
null
```

First clean, then check, then format. One pattern for all ways of typing would be long and would still miss one.

### Key points

- Count the lines that do not match, so that a changed format is noticed.
- Clean first, then check, then format, in separate steps.
- A function in `sub` can look up values and report missing ones.
- Use a parser for HTML, JSON and CSV, and regex for simple flat text.

### Questions

Question: How do you get the fields of a log line reliably?
Answer: With one anchored pattern with named groups, compiled once, and fullmatch on each line. Lines that do not fit are counted and some of them logged. If the program can write JSON logs, I prefer that, because no pattern is needed.

Question: Why can a regex not parse HTML in general?
Answer: Tags can be nested to any depth, and a classic regex cannot count levels. Attributes, comments, scripts and broken markup add many special forms. A parser builds the tree, and then the wanted parts are easy to select.

Question: How do you split a CSV line that contains quoted commas?
Answer: Not with a simple split. I use the CSV library, which knows quotes, doubled quotes and line breaks inside fields. A regex for one field is possible, but it is easy to get a detail wrong.

Question: How do you convert parseHTTPResponse to snake case?
Answer: In two steps. First I put an underscore between a small letter or digit and a capital. Then I put one between a run of capitals and a capital that is followed by a small letter. At the end, everything is changed to lower case, which gives parse_http_response.

## Project: a tokenizer and calculator
A price rule in a shop system is a text such as `total * 0.9 + (shipping - 2)`. To calculate it, a program must first cut it into pieces: names, numbers, operators. This first step is called **tokenizing**, and regex is the right tool for it. You will build a tokenizer, put a small calculator on top, and test both.

### Step 1: name the kinds of pieces

| Kind | Pattern | Example |
|---|---|---|
| `NUMBER` | `\d+(?:\.\d+)?` | `0.9` |
| `NAME` | `[A-Za-z_]\w*` | `shipping` |
| `OP` | `[-+*/()]` | `*` |
| `SKIP` | `\s+` | a space |
| `BAD` | `.` | anything else |

In the class for operators, the dash stands first, so it is a normal character. `BAD` is the important idea: it matches any single character that no other kind has taken. So each error is found and nothing is skipped in silence.

### Step 2: one pattern with named groups

```python
import re

KINDS = {
    "NUMBER": r"\d+(?:\.\d+)?",
    "NAME": r"[A-Za-z_]\w*",
    "OP": r"[-+*/()]",
    "SKIP": r"\s+",
    "BAD": r".",
}
TOKEN = re.compile("|".join(f"(?P<{kind}>{p})" for kind, p in KINDS.items()), re.S)


def tokens(text):
    for match in TOKEN.finditer(text):
        kind = match.lastgroup
        if kind == "SKIP":
            continue
        if kind == "BAD":
            raise ValueError(f"unexpected {match[0]!r} at {match.start()}")
        yield kind, match[0]


print(list(tokens("total * 0.9")))
try:
    list(tokens("total $ 2"))
except ValueError as error:
    print(error)
```

Output:
```text
[('NAME', 'total'), ('OP', '*'), ('NUMBER', '0.9')]
unexpected '$' at 6
```

The parts are joined with `|`, each in a group with the name of its kind. `lastgroup` tells which group matched. `finditer` starts each search where the last match ended. Since `BAD` with the flag `S` takes any character, no position is ever jumped over.

The **order** decides. The first alternative that fits wins, so `BAD` must be the last. If you add keywords such as `if`, they need their own group before `NAME`, with a boundary: `if\b`. Otherwise `iffy` would become `if` and `fy`. If you add `**`, it must stand before `*`.

### Step 3: why the regex stops here

Now you want `2 * (3 + 4)`. The parentheses can be nested to any depth. A regex cannot match pairs of any depth, because it has no counter. This is the border: **regex for the pieces, code for the structure.** The code uses one function for each level of priority. Such a program is called a recursive descent parser.

```python
def evaluate(text, names):
    items = [*tokens(text), ("END", "")]
    place = 0

    def take():
        nonlocal place
        place += 1
        return items[place - 1]

    def atom():
        kind, value = take()
        if kind == "NUMBER":
            return float(value)
        if kind == "NAME":
            return names[value]
        if value == "(":
            result = total()
            if take()[1] != ")":
                raise ValueError("missing )")
            return result
        raise ValueError(f"unexpected {value or 'end'!r}")

    def product():
        result = atom()
        while items[place][1] in ("*", "/"):
            result = result * atom() if take()[1] == "*" else result / atom()
        return result

    def total():
        result = product()
        while items[place][1] in ("+", "-"):
            result = result + product() if take()[1] == "+" else result - product()
        return result

    result = total()
    if items[place][0] != "END":
        raise ValueError(f"unexpected {items[place][1]!r}")
    return result
```

`atom` reads a number, a name or a pair of parentheses. `product` reads atoms joined by `*` or `/`. `total` reads products joined by `+` or `-`. So the priority comes from who calls whom. In the line with `take()[1] == "*"`, Python evaluates the condition first, so the operator is taken before the next atom.

### Step 4: tests

```python
def test_calculator():
    names = {"total": 100.0, "shipping": 7.0}
    good = {
        "2 + 3 * 4": 14,
        "(2 + 3) * 4": 20,
        "10 - 4 - 3": 3,
        "total*0.9 + (shipping - 2)": 95,
    }
    for text, expected in good.items():
        assert evaluate(text, names) == expected, text

    for text in ["", "2 +", "(2", "2 3", "2 $ 3", "1.2.3"]:
        try:
            evaluate(text, names)
        except ValueError:
            continue
        raise AssertionError(f"accepted {text!r}")
```

`10 - 4 - 3` tests that the calculation goes from left to right. The last case is worth a look: `1.2.3` becomes the number `1.2`, then `BAD` for the dot. Write such a test for each kind of error that you can think of. Run the file with `pytest`.

### Step 5: keep it readable

The patterns stand in one dictionary, one on each line, with a name. A new kind is one more line. That is easier to change than a pattern of 90 characters. For speed, note that no pattern here has a repeat inside a repeat, and `\d+`, `\w*` and `\s+` cannot match the same characters at the same place in two ways. So the time grows with the length of the text.

> Do not use Python's `eval` for rules from users. It runs any code. A small evaluator like this one can only do what you wrote.

### Exercise

Add text values such as `"abc"` with escaped quotes, and comments from `#` to the end of the line. Give the two patterns and their places.

### Solution

`"TEXT": r'"(?:[^"\\]|\\.)*"'` and `"COMMENT": r"#[^\n]*"`. Both must stand before `BAD`. Their order among the others does not matter, because no other kind begins with a quote or `#`. Treat `COMMENT` like `SKIP`. A `#` inside a text is safe: at the opening quote, `TEXT` matches the whole value, so the search goes on behind it. This is the big advantage of a tokenizer over a simple "remove everything after #".

### Key points

- Join named groups with `|`, and use `lastgroup` to see which kind matched.
- A last alternative that takes any character finds every error.
- The order of the alternatives decides between kinds.
- Regex finds the pieces, and code handles nesting and priority.

### Questions

Question: Why does the tokenizer have a kind BAD that matches any character?
Answer: The search would otherwise jump over characters that fit no kind, and the error would stay unnoticed. With BAD as the last alternative, each unknown character becomes a match with a position, and the program can report it.

Question: Why can the regex not check balanced parentheses?
Answer: The number of open parentheses can be any size, and a classic regex has no counter or stack. Some engines offer recursion for this, but a few lines of code are clearer. The regex cuts the text into pieces, and the parser handles the pairs.

Question: You add the keyword if to the tokenizer, and the name iffy is cut into two. How do you fix it?
Answer: The keyword needs a word boundary, if\b, and stands before the pattern for names. Then iffy does not fit the keyword and is read as one name. Another way is to read all words as names and to look them up in a set of keywords.

Question: Why is Python's eval a bad way to calculate a formula from a user?
Answer: It runs any Python expression, so a user could read files or start programs. An own evaluator, or a safe library, allows only numbers, known names and a few operators.
