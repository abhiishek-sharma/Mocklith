---
title: Lookarounds, engines and speed
level: advanced
---

## Lookahead and lookbehind
Sometimes the surroundings decide, but they should not be part of the match: a number only when `kg` follows, a name only when `@` stands before it. A **lookaround** checks what is next to a position and uses up no characters.

### The four forms

| Form | Name | True when |
|---|---|---|
| `(?=...)` | lookahead | the pattern fits directly after this place |
| `(?!...)` | negative lookahead | it does not fit after this place |
| `(?<=...)` | lookbehind | the pattern fits directly before this place |
| `(?<!...)` | negative lookbehind | it does not fit before this place |

```python
import re

text = "12 kg, 30 cm, $7, 8 kg"
print(re.findall(r"\d+(?= kg)", text))
print(re.findall(r"(?<=\$)\d+", text))
print(re.sub(r"(?<=\d) (?=kg|cm)", "", text))
```

Output:
```text
['12', '8']
['7']
12kg, 30cm, $7, 8kg
```

In the last line, the match is only the space. The digit before and the unit after are checked and stay untouched. Without lookarounds, you would capture both and write them back.

### The engine can step back in front of a negative lookahead

This is the trap that interviewers like:

```python
import re

text = "12 kg, 30 cm, 7 kg"
print(re.findall(r"\d+(?! kg)", text))
print(re.findall(r"\b\d+\b(?! kg)", text))
```

Output:
```text
['1', '30']
['30']
```

You wanted numbers without `kg`, and got a `1`. The engine first took `12`. The lookahead failed, so `\d+` gave back the 2. After `1` comes `2`, which is not ` kg`, so the check passed. The boundary `\b` after the digits forbids this, because there is no boundary inside a number. Whenever a negative lookahead follows a quantifier, fix the end of the repeated part.

### Several conditions at one place

A lookahead does not move. So you can put several at the start, and each checks the whole text from there. This is how one pattern can demand several things in any order:

```javascript
const strong = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{10,}$/;
for (const word of ["longenough1A", "nocapitals123", "Short1a"]) {
  console.log(word, strong.test(word));
}
```

Output:
```text
longenough1A true
nocapitals123 false
Short1a false
```

Read it as: at the start, somewhere ahead is a small letter; from the start again, somewhere is a capital letter; and a digit; then at least ten characters. In real code, three separate checks give better messages: "a digit is missing" helps more than "invalid".

### Everything except

"A line that does not contain `debug`" has no direct form in regex. With a lookahead, it does:

```python
import re

log = "start ok\ndebug x=1\nend ok"
print(re.findall(r"^(?!.*debug).*$", log, flags=re.M))
```

Output:
```text
['start ok', 'end ok']
```

At each line start, the engine checks that no `debug` follows on this line. Then it takes the line. In a program, `if "debug" not in line` is simpler. The regex form is for tools that accept only a pattern.

`(?:(?!end).)*` is a cousin of it: take characters one by one, as long as `end` does not start here. It matches up to a word of several letters, where a negated class can only exclude single characters.

### Overlapping matches

Matches never overlap, because each uses up its characters. A lookahead with a group inside uses up nothing, so it can find overlapping ones:

```python
import re

print(re.findall(r"aba", "ababa"))
print(re.findall(r"(?=(aba))", "ababa"))
```

Output:
```text
['aba']
['aba', 'aba']
```

### Limits between languages

Python allows only a lookbehind with a **fixed length**: `(?<=ab|cd)` works, and `(?<=a+)` is an error. JavaScript and .NET allow any length. Go and Rust's standard engines have no lookarounds at all. In Python, a capture is often the easy way out: `r"price:\s*(\d+)"` with group 1 does what a lookbehind of unknown length would do.

### Exercise

Insert commas into whole numbers, so that `1234567` becomes `1,234,567`. Think about the places: a comma stands where the number of digits up to the end is a multiple of three, but not at the start.

### Solution

```python
import re


def with_commas(number):
    return re.sub(r"(?<=\d)(?=(?:\d{3})+\b)", ",", str(number))


print([with_commas(n) for n in (7, 1234, 1234567)])
```

Output:
```text
['7', '1,234', '1,234,567']
```

The pattern matches only positions. `(?<=\d)` keeps the comma away from the start. `(?=(?:\d{3})+\b)` says that groups of three digits follow, up to the end of the number. In Python, `f"{number:,}"` does this without a regex.

### Key points

- Lookarounds check the surroundings and are not part of the match.
- After a quantifier, a negative lookahead can be passed by giving back a character.
- Several lookaheads at the start combine conditions in any order.
- Python needs a lookbehind of fixed length, and some engines have no lookarounds.

### Questions

Question: What does it mean that a lookahead is zero-width?
Answer: It checks whether a pattern fits at this position but uses up no characters. The next part of the pattern starts at the same place. So the checked text is not part of the match and can be matched again.

Question: Why does \d+(?! kg) find 1 in the text 12 kg?
Answer: The engine takes 12 and the lookahead fails. It gives back the 2, and after 1 the next character is 2, not a space with kg. So the check passes. A word boundary after \d+ stops the engine from splitting the number.

Question: How do you match lines that do not contain a word?
Answer: With ^(?!.*word).*$ and the multiline flag. The negative lookahead at the start of the line fails if the word is anywhere in it. If I write the code myself, a plain text test is clearer.

Question: Python reports look-behind requires fixed-width pattern. What are your options?
Answer: I capture the part that I need and leave the condition as a normal part of the pattern. Or I use alternatives of the same length. The third-party module regex also allows other lengths.

## How a backtracking engine works
To write fast patterns, you must know what the engine does. Python, JavaScript, Java, PHP, Perl, Ruby and .NET use the same method: they try one way, and when it fails, they go back and try the next. This is **backtracking**.

### Following one match by hand

Take the pattern `a.*c` and the text `abcd`.

1. `a` fits the first character.
2. `.*` is greedy and takes `bcd`, the rest of the text.
3. `c` must match now, but the text is at its end. Failure.
4. The engine goes back to the last decision. `.*` gives back `d` and keeps `bc`.
5. `c` is compared with `d`. Failure.
6. `.*` gives back `c` and keeps `b`.
7. `c` fits. The match is `abc`.

At each quantifier and each `|`, the engine remembers that there were other choices. When something fails later, it returns to the newest choice first. If all choices for one start position fail, it moves one character to the right and begins again.

### A small engine

These 25 lines are a working engine for letters, `.` and `*`. It counts its steps.

```python
class Engine:
    def __init__(self):
        self.steps = 0

    def match_here(self, pattern, text):
        self.steps += 1
        if not pattern:
            return True
        fits = bool(text) and pattern[0] in (text[0], ".")
        if pattern[1:2] == "*":
            # greedy: first take one more, then try to go on without
            return (fits and self.match_here(pattern, text[1:])) or self.match_here(
                pattern[2:], text
            )
        return fits and self.match_here(pattern[1:], text[1:])

    def search(self, pattern, text):
        return any(
            self.match_here(pattern, text[i:]) for i in range(len(text) + 1)
        )


for pattern, text in [("a.*c", "abcd"), ("a.*c", "a" + "b" * 20), ("abc", "xxabc")]:
    engine = Engine()
    print(pattern, engine.search(pattern, text), engine.steps)
```

Output:
```text
a.*c True 9
a.*c False 64
abc True 6
```

The interesting part is `match_here` for the star. `or` is the backtracking: if the first way returns false, the second is tried. For a lazy star, you would only exchange the two sides.

A real engine compiles the pattern first and has many shortcuts. For example, if a pattern must contain the letter `c`, it can first look whether the text has one. But the idea is the same.

### Reading the numbers

The second line failed after 64 steps for 21 characters. The star took everything and gave it back one by one. That is still harmless, because the work grows with the length. With two stars, such as `.*x.*y`, the work can grow with the **square** of the length: for each place of the first star, the second runs over the rest. The next lesson shows how it can get far worse.

### Success is quick, failure is slow

A match needs only one good way. To say "no", the engine must try **all** ways. So a pattern can be fast on every normal text and slow only on texts that nearly fit. Test with such texts.

### What helps the engine

- **An anchor.** `^ERROR` fails at the first character. Without `^`, the engine tries again at each position.
- **A fixed text at the start.** Engines can jump quickly to the next `ERROR`.
- **Exact classes.** `[^"]*"` stops by itself at the quote. `.*"` runs to the end of the line and comes back.
- **No choice that begins the same way.** `(?:abc|abd)` reads `ab` twice. `ab[cd]` does not.
- **Fewer captures.** Use `(?:...)` when you do not need the text.

### The other kind of engine

There is a second method. The engine reads the text once from left to right and keeps **all** possible states of the pattern at the same time. It never goes back. The time grows only with the length of the text, whatever the pattern is. Go's `regexp` package, Rust's `regex` crate and the RE2 library work this way, and so does `grep` for most patterns. The price: no backreferences and no lookarounds, because these need a look back at what was matched.

| Point | Backtracking | All states at once |
|---|---|---|
| Worst case | can grow exponentially | grows with the text |
| Backreferences, lookarounds | yes | no |
| Found in | Python, JavaScript, Java, PHP, .NET | Go, Rust, RE2 |

### Exercise

Both patterns find a line that ends with `;`. For a line of 1,000 letters without a semicolon, which one does more work, and why: `.*;` or `^[^;]*;`?

### Solution

`.*;` starts at position 0, runs to the end and gives back 1,000 characters. Then it starts at position 1 and does nearly the same, and so on. That is about 500,000 steps. (Some engines have a shortcut for a leading `.*`.) `^[^;]*;` can start only at position 0. It runs over all letters, finds no semicolon and gives back. Each earlier position is followed by a letter, so it fails after about 2,000 steps. The anchor makes the difference here, and the class makes the intent clear.

### Key points

- A backtracking engine tries one choice, and returns to the newest choice when it fails.
- A failure is the expensive case, because all ways must be tried.
- Anchors, fixed beginnings and exact classes save the most work.
- Engines that follow all states at once have a safe running time but fewer features.

### Questions

Question: Explain backtracking in a regex engine.
Answer: When there are several ways to go on, the engine takes one and remembers the others. If the rest of the pattern fails, it goes back to the newest open choice and tries the next way. Only when nothing is left does it move the start by one character.

Question: Why is a failing match often slower than a successful one?
Answer: For a success, one way is enough, and the engine stops. To be sure that nothing fits, it must try each combination of its choices, and that for each start position.

Question: How can an anchor make a pattern faster?
Answer: Without an anchor, a failed attempt at position 0 is repeated at position 1, 2 and so on. With ^, the engine knows that only the start is possible and stops after one attempt.

Question: Why do Go and Rust not support backreferences in their standard regex engines?
Answer: Their engines follow all possible states together, so the time grows only with the length of the text. A backreference depends on what was matched on one special way, which does not fit this method. They give up the feature and get a guaranteed running time.

## Catastrophic backtracking and safe patterns
A web shop stood still for half an hour. The cause was one regex that checked a comment field, and one comment with many spaces. This is **catastrophic backtracking**: the number of tries doubles with each character.

### Where the doubling comes from

Look at `^(a+)+$`. The inner `+` takes some letters, and the outer `+` repeats that. For the text `aaa`, there are four ways to divide the letters: `aaa`, `aa|a`, `a|aa`, `a|a|a`. All of them match, so on a fitting text the first way is enough.

Now add one character that does not fit: `aaab`. The end `$` fails, and the engine tries every division before it gives up. This function counts them:

```python
from functools import cache


@cache
def ways(letters):
    if letters == 0:
        return 1
    return sum(ways(letters - first) for first in range(1, letters + 1))


for n in (3, 10, 20, 30):
    print(n, ways(n))
```

Output:
```text
3 4
10 512
20 524288
30 536870912
```

Each letter doubles the work. At 30 letters, the program seems to hang. During that time, Python's `re` holds the interpreter lock, and in JavaScript the whole event loop stands still. So one request can block a server. An attack that uses this is called **ReDoS**, regular expression denial of service.

### How to recognize dangerous patterns

The danger is always the same: **one piece of text can be matched in many ways**, and something after it can fail.

| Pattern | Why |
|---|---|
| `(a+)+`, `(\d+)*`, `(.*)*` | a repeat inside a repeat, with nothing between |
| `(a\|aa)+`, `(\w\|\d)+` | alternatives that can match the same text |
| `(\w+\s?)*$` | the separator is optional, so words can be split anywhere |
| `\s*,?\s*` in a loop | two neighbors that both take spaces |
| `.*.*=` | not exponential, but grows with the square of the length |

A nested repeat is safe when something required separates the rounds. `(?:\w+,)*` is fine, because each round needs a comma, and `\w` cannot match it. There is only one way to divide the text.

### Repairing a pattern

A list of numbers with commas is allowed:

```python
import re

risky = re.compile(r"(\d+,?)*")
safe = re.compile(r"(?:\d+(?:,\d+)*,?)?")
for text in ["1,22,333", "7,", "", "1,,2", "1,a"]:
    print(repr(text), bool(risky.fullmatch(text)), bool(safe.fullmatch(text)))
print(safe.fullmatch("1" * 50_000 + "x"))
```

Output:
```text
'1,22,333' True True
'7,' True True
'' True True
'1,,2' False False
'1,a' False False
None
```

Both accept the same texts. In `risky`, the comma is optional, so `333` can be one round or three. In `safe`, a new number begins only after a real comma. The last line would never end with the first pattern. The method is: write the first item, then a group with "separator plus item". It works for all lists.

### Taking the choice away

Some engines let you forbid the way back. A **possessive quantifier** `a++` takes all it can and never gives back. An **atomic group** `(?>...)` forgets its inner choices after it has matched. Java and PCRE have both, and Python since version 3.11:

```python
import re

print(re.search(r"\d+(?! kg)", "12 kg").group())
print(re.search(r"\d++(?! kg)", "12 kg"))
print(bool(re.fullmatch(r"(?>a+)+b", "a" * 5_000 + "b")))
print(bool(re.fullmatch(r"(?>a+)+b", "a" * 5_000)))
```

Output:
```text
1
None
True
False
```

JavaScript has neither. There, a lookahead with a backreference does the same job, because a lookahead never gives back: `(?=(a+))\1`. It is hard to read, so prefer to rewrite the pattern.

### Protecting a system

1. **Limit the length** of the input before the regex sees it. A name of 100,000 characters is wrong anyway. This is the cheapest protection.
2. **Never run patterns from users** in a backtracking engine. Use an engine with a safe running time, such as RE2.
3. **Test with bad input.** For each pattern on foreign data, run a long text that nearly fits, with a time limit.
4. **Use a tool** that searches the code for dangerous patterns, and check copied patterns with special care.
5. Set a **timeout** where the platform has one, as .NET does. Python's `re` has none.

> Do not only look at patterns for validation. A pattern in `split` or `replace`, such as `\s+$` for removing spaces at the end, can also be slow: on 50,000 spaces inside a line, it starts at each space again. Use the string method `rstrip` or `trimEnd`.

### Exercise

`^(\w+\s?)*$` checks that a text has only words and single spaces. Explain why it is dangerous, and write a safe version.

### Solution

The space is optional, so `hello` can be one round or five rounds of `\w+`. With a wrong character at the end, all divisions are tried. In the safe version, each new word needs a space before it:

```javascript
const safe = /^(?:\w+(?:\s\w+)*\s?)?$/;
console.log(safe.test("two words"), safe.test("two  words"), safe.test(""));
console.log(safe.test("a".repeat(50000) + "!"));
```

Output:
```text
true false true
false
```

### Key points

- Danger comes when one text can be divided in many ways and something after it fails.
- Write lists as "item, then separator plus item", and never with an optional separator.
- Limit the length of the input before you use a regex on it.
- Atomic groups and possessive quantifiers stop the way back, where the engine has them.

### Questions

Question: What is catastrophic backtracking?
Answer: The engine tries a number of ways that doubles with each more character. It happens when a repeated part can match the same text in many divisions, such as (a+)+, and the text does not match at the end. A short input can then take minutes or hours.

Question: Why did the pattern pass all tests and stop the server later?
Answer: For matching texts, the first way is enough, so it is fast. Only a longer text that nearly matches makes the engine try all ways. The tests had no such text. I add one with a time limit.

Question: How do you repair (\d+,?)*?
Answer: Make the separator required between items: \d+(?:,\d+)*,? and make the whole optional if empty input is allowed. Then each text can be divided in only one way.

Question: Your service lets customers enter their own search patterns. How do you keep it safe?
Answer: I use an engine with linear time such as RE2, limit the length of patterns and texts, and run the work with a time limit away from the main process. In a backtracking engine, a customer could block a worker with ten characters.

## Dialects: from grep to Java
You learned the pattern in Python, and `grep` finds nothing with it. Regex is not one language. It is a family with the same core and many small differences. This lesson is the map.

### The families

- **POSIX basic** (BRE): old tools such as `grep` and `sed` without options. `+`, `?`, `|`, `(`, `)` and `{` are normal characters there. With a backslash, they get their meaning, some of them only in the GNU versions.
- **POSIX extended** (ERE): `grep -E`, `sed -E`, `awk`. The characters have their meaning without a backslash. There is no `\d`, no lazy quantifier and no lookaround.
- **Perl style**: PCRE (PHP, `grep -P`, many tools), Python, Java, JavaScript, .NET, Ruby. All the features of this course, with differences in detail.
- **RE2 style**: Go, Rust, many cloud services. Like Perl style, without backreferences and lookarounds.

```bash
printf 'id 7\nid 42\nname\n' > /tmp/regex_demo.txt
grep 'id [0-9]+' /tmp/regex_demo.txt || echo "nothing"
grep -E 'id [0-9]+' /tmp/regex_demo.txt
grep -cE '^id [0-9]{2}$' /tmp/regex_demo.txt
rm /tmp/regex_demo.txt
```

Output:
```text
nothing
id 7
id 42
1
```

The first command looked for a real plus sign. In the shell, always put a pattern into single quotes, so that the shell leaves `$`, `*` and `\` alone.

### Feature table

| Feature | Python `re` | JavaScript | Java | PCRE | Go, Rust | `grep -E` |
|---|---|---|---|---|---|---|
| `\d`, `\w` | yes | yes | yes | yes | yes | `[0-9]`, `[[:alpha:]]` |
| lazy `*?` | yes | yes | yes | yes | yes | no |
| lookahead | yes | yes | yes | yes | no | no |
| lookbehind | fixed length | any length | limited length | limited length | no | no |
| backreference | yes | yes | yes | yes | no | often |
| named group | `(?P<n>` | `(?<n>` | `(?<n>` | both | both in new versions | no |
| atomic group | since 3.11 | no | yes | yes | no | no |
| `\p{L}` | no | with `u` | yes | yes | yes | no |
| recursion | no | no | no | yes | no | no |

GNU tools know `\w` and `\b` as an addition. On other systems, this is not certain, so scripts that must run everywhere use classes such as `[[:space:]]`.

### Two different ideas of "the" match

Perl-style engines take the first alternative that works. POSIX tools take the **longest** match. For the text `JavaScript`, the pattern `Java|JavaScript` gives `Java` in Python and `JavaScript` in `grep -oE`.

```bash
echo 'JavaScript' | grep -oE 'Java|JavaScript'
```

Output:
```text
JavaScript
```

Go follows the first-match rule by default, although it follows all states at once.

### The same task in four languages

Go returns the groups of the first match as a slice:

```go
package main

import (
	"fmt"
	"regexp"
)

func main() {
	pattern := regexp.MustCompile(`user=(\w+) status=(\d+)`)
	fmt.Println(pattern.FindStringSubmatch("user=asha status=500")[1:])
	_, err := regexp.Compile(`a(?=b)`)
	fmt.Println(err != nil)
}
```

Output:
```text
[asha 500]
true
```

Java separates the pattern from the matcher, and strings need doubled backslashes:

```java
import java.util.regex.*;

public class Main {
    public static void main(String[] args) {
        Pattern p = Pattern.compile("user=(?<user>\\w+)");
        Matcher m = p.matcher("user=asha status=500");
        System.out.println(m.find() + " " + m.group("user"));
        System.out.println("user=asha".matches("\\w+"));
        System.out.println("a.b.c".split(".").length);
        System.out.println("a.b.c".split("\\.").length);
    }
}
```

Output:
```text
true asha
false
0
3
```

In Java, `find` searches, and `matches` must cover the whole text. `split` takes a **regex**, so `split(".")` cuts at every character and leaves nothing. This is a famous Java bug.

### In databases and editors

PostgreSQL has the operator `~`, MySQL has `REGEXP`, and SQLite needs a function from outside. A regex condition reads every row, because a normal index cannot help. Editors use a Perl-style dialect with `$1` in replacements, and Vim has its own rules: `\v` at the start makes them similar.

### Moving a pattern

When you move a pattern to another tool, check five things: how the backslash is written in the string, the form of named groups, lookarounds and backreferences, the meaning of `\d`, `\w` and `$`, and first or longest alternative. Then run the same list of test texts in the new place.

### Exercise

This works in Python: `re.findall(r"(?<=user=)\w+", log)`. Give a version for `grep` on Linux, one for Go, and one that works with every `sed -E`.

### Solution

`grep -oP '(?<=user=)\w+' app.log` uses the PCRE option of GNU grep. In Go, there is no lookbehind, so capture: the pattern is `user=(\w+)`, and the result is group 1 of each match from `FindAllStringSubmatch`. For `sed`, print the group only when the line matches: `sed -nE 's/.*user=([[:alnum:]_]+).*/\1/p' app.log`. It gives one result per line, the last one, because the first `.*` is greedy.

### Key points

- Old tools need `-E` for the modern meaning of `+`, `?`, `|` and `( )`.
- Go and Rust have no lookarounds and no backreferences.
- POSIX tools prefer the longest match, and most languages take the first alternative that fits.
- Java's `split` and `replaceAll` take a regex, so a dot must be escaped.

### Questions

Question: A pattern with + works in Python and finds nothing with grep. Why?
Answer: Without an option, grep uses basic syntax, where the plus is a normal character. Use grep -E, or write \+ with GNU grep. Shorthands such as \d need grep -P or a class like [0-9].

Question: Why does "a.b.c".split(".") return an empty array in Java?
Answer: The argument is a regex, and the dot matches every character. So everything is a separator, only empty parts remain, and Java removes empty parts at the end. Write split("\\.") or use Pattern.quote.

Question: How does Java|JavaScript behave in different engines on the text JavaScript?
Answer: Perl-style engines try the alternatives in order and return Java. POSIX tools such as grep -E return the longest match, JavaScript. Putting the longer one first gives the same result everywhere.

Question: You must port a pattern with a lookahead to Go. What do you do?
Answer: Go's engine has none. I match a wider text and capture the part that I need, or I match first and check the condition in code. If several conditions were combined with lookaheads, they become separate tests.
