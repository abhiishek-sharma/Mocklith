---
title: Reading and writing patterns
level: basic
---

## Literals and special characters
You have a log with 40,000 lines and want every line with an order number such as `ORD-1042`. A normal search finds one fixed text. You need "ORD, a dash, then some digits". A **regular expression**, or **regex**, is a short pattern that describes a set of texts. Editors, databases, command line tools and nearly all programming languages can use one.

### How a match works

The regex **engine** starts at the first character of the text and tries to fit the pattern there. If it does not fit, the engine moves one character to the right and tries again. The first place that fits is the match. So `cat` finds the letters c, a, t in a row, also inside `concatenate`.

```python
import re

text = "Order ORD-1042 is ready, ORD-1043 is not"
match = re.search("ORD-1043", text)
print(match.group(), match.start(), match.end())
print(re.search("ORD-2000", text))
print(re.findall("OR", "OR or ORD"))
```

Output:
```text
ORD-1043 25 33
None
['OR', 'OR']
```

`re.search` returns the first match or `None`. `start` is the position of the first character, counted from 0, and `end` is the position after the last one. `re.findall` returns all matches as a list. Upper and lower case count, so `or` was not found.

### Characters with a special meaning

Most characters stand for themselves. These do not:

| Character | Meaning |
|---|---|
| `.` | any single character, except a line break |
| `^` `$` | start and end |
| `*` `+` `?` `{ }` | how often the thing before may appear |
| `[ ]` | one character from a set |
| `( )` | a group |
| `\|` | or |
| `\` | takes away or gives a special meaning |

To match one of them as a normal character, put a backslash before it. This is called **escaping**: `\.` is a real dot, `\?` a question mark and `\\` one backslash. For a letter, the backslash does the opposite and gives it a meaning: `\d` is a digit, `\n` a line break and `\t` a tab.

### The dot, and the mistake with it

```python
import re

names = ["v1.2", "v1x2", "v1-2", "v12"]
print([n for n in names if re.search(r"1.2", n)])
print([n for n in names if re.search(r"1\.2", n)])
```

Output:
```text
['v1.2', 'v1x2', 'v1-2']
['v1.2']
```

The pattern `1.2` finds the version that you wanted, and two others too. `v12` does not match, because the dot needs exactly one character. This mistake is common because the first test always works. So test each pattern with texts that must **not** match.

### Two languages in one string

A pattern is written inside a string of your programming language, and that language has its own use for the backslash. In Python, `"\b"` is a control character, not the two characters backslash and b. A **raw string**, `r"\b"`, keeps the backslash. Write every pattern in Python as a raw string.

JavaScript has regex literals between slashes, where nothing is doubled: `/1\.2/`. Inside them, a slash is written `\/`. When you build a regex from a string, each backslash must be written twice:

```javascript
const text = "v1.2 and v1x2";
console.log(text.match(/1\.2/)[0]);
console.log(new RegExp("1\\.2").test("v1x2"));
console.log(new RegExp("1\.2").test("v1x2"));
```

Output:
```text
1.2
false
true
```

In the last line, the string `"1\.2"` lost its backslash before the regex engine saw it, so the dot is special again. Java, C# and others have the same problem with normal strings.

### Text from users inside a pattern

If you search for something that a user typed, special characters in it change the pattern. A search for `C++` fails with an error, and `a.b` finds too much. Python has `re.escape(text)`, which puts a backslash before every character that needs one. Use it whenever a value becomes part of a pattern. If you only search for a fixed text, a normal method such as `in`, `find` or `replace` is simpler and faster.

### Exercise

You need all prices of the form `$5.00` in a text, but only for this exact price. Write the pattern in Python for the text `"$5.00 or 5.00 or $5x00"` and count the matches.

### Solution

```python
import re

text = "$5.00 or 5.00 or $5x00"
print(re.findall(r"\$5\.00", text))
print(re.escape("$5.00"))
```

Output:
```text
['$5.00']
\$5\.00
```

Both `$` and `.` are special and need a backslash. `re.escape` builds the same pattern from the plain text.

### Key points

- A regex describes text, and the engine looks for the first place where it fits.
- A dot matches almost any character, so write `\.` for a real dot.
- Use raw strings in Python, and double the backslash in patterns made from normal strings.
- Escape user input before it becomes part of a pattern.

### Questions

Question: Why can a pattern with an unescaped dot pass your first test and still be wrong?
Answer: The dot matches almost any character, including a real dot. So the expected text is found, but wrong texts with another character at this place are found too. You notice it only when you test values that must not match.

Question: Why do Python programmers write patterns as raw strings?
Answer: In a normal string, Python handles the backslash first, so "\b" becomes a control character before the regex engine sees it. A raw string passes the backslash on unchanged. Then the pattern in the code is the pattern that the engine gets.

Question: A search box puts the user's text into a regex. What can go wrong?
Answer: Characters such as +, ( or . have a special meaning, so the search fails or finds wrong things. An evil pattern can even make the program hang. Escape the text, or use a plain text search.

Question: When should you not use a regex at all?
Answer: When a fixed text, a prefix or a suffix is enough, normal string methods are clearer and faster. When the text has a nested structure, such as HTML, JSON or program code, use a parser made for it.

## Character classes and shorthands
Often you know the kind of a character, but not which one: a digit, a letter, "a, b or c". A **character class** in square brackets describes one character from a set.

### Sets, ranges and negation

- `[abc]` matches one a, b or c.
- `[0-9]` matches one digit, and `[A-Fa-f0-9]` one hexadecimal digit.
- `[^0-9]` matches one character that is **not** a digit. The `^` at the start turns the set round.

A class matches exactly **one** character, no matter how long the list is. And `[^0-9]` needs a character to be there. It does not match "nothing", and it also matches a line break.

```python
import re

text = "Room B12, seat 7"
print(re.findall(r"[A-Z][0-9]", text))
print(re.findall(r"[^a-zA-Z ]", text))
print(re.sub(r"[^A-Za-z0-9]", "", text))
```

Output:
```text
['B1']
['1', '2', ',', '7']
RoomB12seat7
```

`re.sub` replaces every match, here with an empty text. The class says what to **keep**, and the `^` turns it into "everything else".

### Special characters inside brackets

Most special characters lose their meaning in a class. `[.+*]` is a dot, a plus or a star. Four characters still need care:

| Character | In a class |
|---|---|
| `]` | ends the class, so write `\]` |
| `\` | escapes, so write `\\` |
| `^` | negates, but only at the first place |
| `-` | makes a range, except at the start or the end |

`[a-z-]` allows letters and a dash. `[+--]` is a range from plus to dash by accident. Put a dash at the end or escape it.

A range follows the character codes. `[A-z]` looks like "all letters", but between `Z` and `a` there are also `[ \ ] ^ _` and a backtick. Write `[A-Za-z]`.

### Shorthands

| Shorthand | Same as (basic form) | Opposite |
|---|---|---|
| `\d` | `[0-9]` | `\D` |
| `\w` | `[A-Za-z0-9_]` | `\W` |
| `\s` | space, tab, line breaks and other white space | `\S` |

They also work inside a class: `[\w.-]` is a letter, digit, underscore, dot or dash. `[\s\S]` means every character, line breaks included.

### They differ between languages

In Python, patterns for normal strings know **Unicode**. `\d` also matches digits of other scripts, and `\w` matches letters such as é or अ. In JavaScript, both match only the basic Latin set.

```python
import re

print(re.findall(r"\w+", "café 42 नमस्ते"))
print(re.findall(r"\w+", "café 42", flags=re.ASCII))
print(bool(re.fullmatch(r"\d", "५")), bool(re.fullmatch(r"[0-9]", "५")))
```

Output:
```text
['café', '42', 'नमस', 'त']
['caf', '42']
True False
```

```javascript
console.log("café 42".match(/\w+/g));
console.log("café 42".match(/[\p{L}\p{N}]+/gu));
```

Output:
```text
[ 'caf', '42' ]
[ 'café', '42' ]
```

`+` means "one or more" and comes in the next lesson. `५` is the digit five in Devanagari. If a value goes on to a system that knows only 0 to 9, write `[0-9]` and not `\d` in Python. The word in Devanagari was cut, because some of its vowel signs are marks and not letters. `\p{L}` means "a letter in any script", and it needs the flag `u` in JavaScript. A later lesson explains it.

### Reading a pattern aloud

`[A-Z]\d\d-[^\s]` reads: one capital letter, a digit, a digit, a dash, one character that is no white space. Read each pattern like this, piece by piece. If you cannot say it, you cannot trust it.

### Exercise

Find all hexadecimal color values with exactly three digits in `"#fff, #12g, #A0c"`. Each has a `#` followed by three hexadecimal digits.

### Solution

```python
import re

text = "#fff, #12g, #A0c"
print(re.findall(r"#[0-9a-fA-F][0-9a-fA-F][0-9a-fA-F]", text))
```

Output:
```text
['#fff', '#A0c']
```

`g` is not in the class, so `#12g` fails at its last character. The repetition is clumsy, and the next lesson shortens it to `{3}`.

### Key points

- A class in brackets matches exactly one character from a set.
- `^` at the start of a class negates it, and the class still needs one character.
- `[A-z]` contains more than letters, so write `[A-Za-z]`.
- `\d` and `\w` know Unicode in Python and only basic Latin in JavaScript.

### Questions

Question: How many characters does [a-z0-9] match?
Answer: Exactly one. The brackets describe a set to choose from. To match more, add a quantifier such as + after the class.

Question: What is wrong with [A-z]?
Answer: The range follows the character codes. Between the capital and the small letters there are six other characters, such as the underscore and the square brackets. They match too. The right class is [A-Za-z].

Question: A Python program accepts a phone number checked with \d, and another system rejects it. How can that be?
Answer: In Python, \d matches digits of all scripts, for example Arabic or Devanagari digits. The other system probably expects 0 to 9. Use [0-9] or the ASCII flag for such values.

Question: What does [^,] match, and what does it not match?
Answer: One character that is not a comma, including spaces and line breaks. It does not match an empty place, so it fails at the end of the text.

## Quantifiers, anchors and boundaries
So far, each piece of a pattern matched one character. **Quantifiers** say how often a piece may repeat. **Anchors** say where in the text you are. With both, you can describe complete values.

### Quantifiers

| Quantifier | The piece before it appears |
|---|---|
| `?` | zero times or once |
| `*` | any number of times, also zero |
| `+` | at least once |
| `{3}` | exactly three times |
| `{2,4}` | two to four times |
| `{2,}` | at least two times |

A quantifier belongs to the **one** piece directly before it. `ab+` is an a and then many b. For more characters, use a group, which the next lesson explains: `(?:ab)+`.

```python
import re

print(re.findall(r"colou?r", "color colour colr"))
print(re.findall(r"\d{2,3}", "7 42 1999"))
print(re.findall(r"go*d", "gd god good"))
```

Output:
```text
['color', 'colour']
['42', '199']
['gd', 'god', 'good']
```

Look at the second result. From `1999`, the pattern took three digits. The remaining 9 was too short for a match. The quantifier does not mean "the number has two or three digits". It means "take two or three digits here". For the first meaning, you need to say what stands around.

Quantifiers take as much as they can. This is called **greedy**, and a later lesson is about it.

> A piece that may appear zero times can match nothing at all. `re.findall(r"\d*", "a1")` returns `['', '1', '']`. Empty matches are a common surprise, so use `+` when at least one character must be there.

### Anchors

Anchors match a **position**, not a character.

- `^` is the start of the text.
- `$` is the end of the text.
- `\b` is a **word boundary**: a place between a word character (`\w`) and something else, or at the edge of the text.
- `\B` is a place that is no word boundary.

```python
import re

text = "cat catalog bobcat"
print(re.sub(r"cat", "dog", text))
print(re.sub(r"\bcat\b", "dog", text))
print(re.sub(r"\bcat", "dog", text))
```

Output:
```text
dog dogalog bobdog
dog catalog bobcat
dog dogalog bobcat
```

`\bcat\b` finds the whole word only. Remember that an underscore and digits are word characters. So there is no boundary in `cat_2`, and in `e-mail` there are boundaries around the dash.

### Finding and checking are different tasks

A **search** succeeds when the pattern fits anywhere. To **check** a whole value, the pattern must cover all of it.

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

A missing anchor is the most frequent validation bug, and some of them are security holes. In Python, use `re.fullmatch`. In JavaScript, write `^` and `$`: `/^[A-Z]{2}\d{3}$/.test(code)`.

Be careful with `$` in Python and in several other languages. It also matches before a line break at the very end:

```python
import re

print(bool(re.search(r"^\d+$", "123\n")))
print(bool(re.fullmatch(r"\d+", "123\n")))
```

Output:
```text
True
False
```

In JavaScript, `$` without the flag `m` is only the real end. In Python, `\Z` means the real end.

### Characters, not numbers

A regex sees characters. It does not know that 45 is greater than 31. `\d{1,2}` accepts 0, 45 and 99 as a day of the month. You can describe the allowed digits, as in `0[1-9]|[12]\d|3[01]`, but such patterns grow quickly and are hard to check. For ranges of numbers, let the regex find the digits, turn them into a number and compare it in code. The chapter with solved tasks does this for dates.

### Exercise

A product code has 2 or 3 capital letters, a dash, and 4 digits, with an optional letter `X` at the end. Write a check in JavaScript, and test `AB-1234`, `ABC-0001X`, `A-1234`, `AB-12345`.

### Solution

```javascript
const code = /^[A-Z]{2,3}-\d{4}X?$/;
for (const value of ["AB-1234", "ABC-0001X", "A-1234", "AB-12345"]) {
  console.log(value, code.test(value));
}
```

Output:
```text
AB-1234 true
ABC-0001X true
A-1234 false
AB-12345 false
```

Without `$`, the last value would pass, because its first four digits fit.

### Key points

- A quantifier repeats the one piece before it, and takes as much as it can.
- `*` and `?` allow nothing at all, so they can give empty matches.
- `\b` matches the edge of a word and uses up no character.
- To check a value, the pattern must cover the whole text.

### Questions

Question: A form checks a postal code with a search, and wrong values get through. What is the likely mistake?
Answer: The pattern is not anchored, so it is enough that a valid code appears somewhere in the input. Use fullmatch in Python, or ^ and $ around the whole pattern.

Question: What is the difference between * and +?
Answer: The star allows zero or more repetitions, and the plus needs at least one. With the star, a pattern can match an empty text, which is a frequent cause of strange results in findall and replace.

Question: Why does \bcat\b not find cat in cat_food?
Answer: The underscore is a word character, just like letters and digits. So there is no boundary between t and the underscore. If underscores should separate words, look for non-letters around the word in another way, for example with lookarounds.

Question: Does ^\d+$ guarantee in Python that the text has only digits?
Answer: Not completely. The dollar sign also matches before a final line break, so "123\n" passes. And \d accepts digits of other scripts. Use re.fullmatch with [0-9]+.

## Groups, alternatives and backreferences
A date has three parts, and you want each of them. A file name ends with `jpg` or `png`. A word appears twice by mistake. All three tasks need parentheses.

### What parentheses do

Parentheses have two jobs. They **group** pieces, so a quantifier or an "or" applies to all of them. And they **capture** the text that matched, so that you can read it later.

```python
import re

line = "2031-04-09 ERROR disk full"
match = re.search(r"(\d{4})-(\d{2})-(\d{2}) (\w+)", line)
print(match.group(0))
print(match.group(1), match.group(4))
print(match.groups())
```

Output:
```text
2031-04-09 ERROR
2031 ERROR
('2031', '04', '09', 'ERROR')
```

Groups are numbered by their opening parenthesis, from left to right, starting with 1. Group 0 is the whole match.

### Names and groups without capture

Numbers change when somebody adds a group. Give important groups a **name**. And when you need parentheses only for grouping, write `(?:...)`, a **non-capturing group**.

```javascript
const pattern = /(?<year>\d{4})-(?<month>\d{2})(?:-\d{2})?/;
const { groups } = "due 2031-04-09".match(pattern);
console.log(groups.year, groups.month);

const again = "due 2031-05".match(pattern);
console.log(again[0], again.groups.month);
```

Output:
```text
2031 04
2031-05 05
```

`(?:-\d{2})?` makes the day optional as one unit. JavaScript writes names as `(?<year>...)`. Python writes `(?P<year>...)` and reads them with `match["year"]` or `match.groupdict()`.

A group that did not take part gives `None` in Python and `undefined` in JavaScript. A group inside a repetition keeps only its **last** value: `(\d)+` on `123` captures `3`.

### Alternatives

The bar means "or", and it has the lowest priority of all. It splits everything around it:

```python
import re

for word in ["cat", "catalog", "hotdog"]:
    wrong = bool(re.search(r"^cat|dog$", word))
    right = bool(re.search(r"^(?:cat|dog)$", word))
    print(word, wrong, right)
```

Output:
```text
cat True True
catalog True False
hotdog True False
```

`^cat|dog$` means "starts with cat" or "ends with dog". The group limits the choice.

Alternatives are tried from left to right, and the engines of Python and JavaScript take the first that fits, not the longest:

```python
import re

print(re.findall(r"Java|JavaScript", "JavaScript"))
print(re.findall(r"JavaScript|Java", "JavaScript"))
```

Output:
```text
['Java']
['JavaScript']
```

So put the longer alternative first, or add a boundary: `\b(?:Java|JavaScript)\b`. For single characters, a class is better than a choice: `[abc]` and not `a|b|c`.

### findall and groups in Python

`findall` behaves differently when the pattern has groups. Without a group, you get the whole matches. With one group, you get only its text, and with several you get tuples.

```python
import re

text = "a.jpg b.png c.txt"
print(re.findall(r"\w+\.(jpg|png)", text))
print(re.findall(r"\w+\.(?:jpg|png)", text))
print(re.findall(r"(\w+)\.(jpg|png)", text))
```

Output:
```text
['jpg', 'png']
['a.jpg', 'b.png']
[('a', 'jpg'), ('b', 'png')]
```

The first line surprises nearly everyone once. If you only want to group, use `(?:...)`.

### Backreferences

A **backreference** matches the same text again that a group has captured. `\1` is the text of group 1:

```python
import re

text = "it was the the best day of of all"
print(re.findall(r"\b(\w+) \1\b", text))
print(re.sub(r"\b(\w+) \1\b", r"\1", text))
print(re.findall(r"""(["'])(.*?)\1""", """say "it's" or 'no'"""))
```

Output:
```text
['the', 'of']
it was the best day of all
[('"', "it's"), ("'", 'no')]
```

The last pattern finds a text in quotes, where the closing quote must be the same as the opening one. `.*?` means "as little as possible", and the lesson on greedy matching explains it. A backreference repeats the **text**, not the pattern. `(\d)\1` finds `33` and not `34`. For a named group, write `(?P=name)` in Python and `\k<name>` in JavaScript.

### Exercise

Lines have the form `name=value` or `name="value with spaces"`. Write one Python pattern with named groups that gives name and value for both, without the quotes. Test it with `size=10` and `title="Red cup"`.

### Solution

```python
import re

pattern = re.compile(r'(?P<name>\w+)=(?:"(?P<quoted>[^"]*)"|(?P<plain>\S+))')
for line in ["size=10", 'title="Red cup"']:
    m = pattern.fullmatch(line)
    value = m["plain"] if m["quoted"] is None else m["quoted"]
    print(m["name"], value)
```

Output:
```text
size 10
title Red cup
```

The quoted form stands first, because `\S+` would also accept a quote. The test with `is None` keeps an empty quoted value apart from a missing one.

### Key points

- Parentheses group and capture, and `(?:...)` only groups.
- The bar splits the whole pattern unless a group limits it.
- The first alternative that fits wins, so put longer ones first.
- `\1` matches the same text again that group 1 captured.

### Questions

Question: Why does ^cat|dog$ match the word catalog?
Answer: The bar has the lowest priority, so the pattern means starts with cat, or ends with dog. Catalog starts with cat. Use ^(?:cat|dog)$ to allow exactly the two words.

Question: What is the difference between (abc) and (?:abc)?
Answer: Both group the pieces. The first also stores the matched text under a number. The second stores nothing, so it does not change the numbers of other groups and does not change what findall returns.

Question: re.findall returns only the endings of file names and not the full names. Why?
Answer: The pattern contains a capturing group for the ending. With one group, findall returns the text of this group. Make it non-capturing, or put a group around the whole name.

Question: What does (\w)\1 find?
Answer: Two equal word characters in a row, such as ll in hello. The backreference repeats the text that was captured, not the pattern, so ab does not match.
