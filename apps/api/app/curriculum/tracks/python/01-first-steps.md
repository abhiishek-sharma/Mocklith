---
title: First steps
level: basic
---

## Install Python and run a program
A computer follows instructions that are written as numbers. Nobody wants to write those by hand, so we write text in a programming language and let another program do the rest. For Python, that other program is called the **interpreter**. You give it a text file, and it carries out the instructions in the file from top to bottom.

The word Python means two things: the language and its rules, and the interpreter that runs it. The usual interpreter is **CPython**, which is written in the language C. When people say "install Python", they mean CPython.

### Installing and checking

On Windows and macOS you download an installer from the official Python site. On Linux, Python 3 is often there already, or you add it with the package manager of your system. Then open a terminal, which is a window where you type commands, and ask for the version.

```bash
python3 --version
```

It prints something like `Python 3.13.2`. On Windows the command is usually `python` or `py`. If the terminal says that the command is not found, Python is not installed, or its folder is not on the list of places that the terminal searches, which is called the `PATH`. The Windows installer has a box that adds it for you.

Python 2 stopped being supported in 2020. Everything in this course is Python 3, and a feature that needs a newer version is marked.

### Two ways to run code

The first way is the **interactive shell**. Type `python3` alone, and you get a prompt that looks like `>>>`. Each line runs as soon as you press Enter, and the shell shows the result. It is the fastest way to try one idea. `help(str)` shows the documentation of something, and `dir("tea")` lists what a value offers. Type `exit()` to leave.

```text
>>> 7 * 6
42
>>> "tea".upper()
'TEA'
```

The second way is a **script**: a plain text file whose name ends in `.py`. Write this in a file called `greet.py`.

```python
# Say hello to two people.
name = "Mina"
print("Hello,", name)
print("Hello,", "Omar")
```

Output:
```text
Hello, Mina
Hello, Omar
```

Run it from the folder where the file is saved, with `python3 greet.py`.

- The first line is a **comment**. Python ignores everything after `#` on a line. Use comments to say why, because the code already says what.
- `name = "Mina"` makes a name for the text, so that you can use it later.
- `print(...)` shows its arguments, with one space between them, and ends the line. In a script you must print a value to see it. Only the interactive shell shows results by itself.

### Indentation is part of the language

Many languages mark a group of lines with braces. Python uses the spaces at the start of the line. The standard is four spaces for each level.

```python
temperature = 31
if temperature > 30:
    print("It is hot.")
    print("Drink water.")
print("Done.")
```

Output:
```text
It is hot.
Drink water.
Done.
```

The two indented lines belong to the `if`. The last line does not, so it always runs. If you mix tabs and spaces, or indent a line for no reason, Python stops with an `IndentationError` or a `TabError`. Set your editor to insert four spaces when you press Tab, and the problem goes away.

### When something goes wrong

If the text is not valid Python, you get a `SyntaxError`, and nothing in the file runs at all. The message names the file and the line. The real mistake is sometimes on the line before, for example a bracket that was never closed.

If the text is valid but a step fails, the lines above it have already run, and Python prints a **traceback**. Read the last line first: it names the error.

> Do not call your own file `random.py`, `json.py` or any other name from Python's library. When a script says `import random`, Python looks in the script's folder first, finds your file, and the program fails in a confusing way.

### Asking the user for input

`input("Your name: ")` shows the text, waits for a line from the keyboard, and gives it back as text. It is always text, even when the user types digits. To calculate with it, convert it: `age = int(input("Age: "))`.

### Exercise

Write a script that keeps a product name and a price in two names, and prints one line: `Notebook costs 4 dollars`. Then change only the two values and run it again with another product.

### Solution

```python
product = "Notebook"
price = 4
print(product, "costs", price, "dollars")
```

Output:
```text
Notebook costs 4 dollars
```

`print` accepts text and numbers together and puts a space between them, so nothing needs to be converted.

### Key points

- The interpreter runs a `.py` file from top to bottom, and CPython is the usual interpreter.
- Use the interactive shell to try one line, and a script for anything you want to keep.
- Indentation marks which lines belong together. Use four spaces.
- A `SyntaxError` stops the whole file before it starts. Other errors happen while it runs.
- `input` always gives back text.

### Questions

Question: What is CPython?
Answer: It is the standard implementation of the Python language, written in C. The language is the set of rules, and CPython is the program that reads and runs code that follows them. Other implementations exist, such as PyPy.

Question: What is the difference between a SyntaxError and an error while the program runs?
Answer: A SyntaxError means that Python cannot read the file as valid code, so no line of it runs. Other errors, such as a division by zero, appear only when the failing line is reached, so the lines before it have already done their work.

Question: A new teammate's script fails at import random with a strange error, but random works in the shell. What do you check first?
Answer: I check whether their folder has a file called random.py. Python searches the folder of the script before the standard library, so their file is imported instead of the real module. Renaming the file fixes it.

## Numbers, names and operators
Almost every program calculates something: a total, an average, a page number. Python has two number types for daily work. An **int** is a whole number. A **float** is a number with a decimal point.

An int has no size limit except your memory, so `2 ** 200` gives an exact answer. In many other languages it would overflow. A float uses 64 bits, which gives about 15 to 17 correct digits. That is a lot, but not exact, and we will see why that matters.

### The arithmetic operators

| Operator | Meaning | Example | Result |
|---|---|---|---|
| `+` `-` `*` | add, subtract, multiply | `7 * 3` | `21` |
| `/` | divide, always a float | `8 / 2` | `4.0` |
| `//` | divide and round down | `7 // 2` | `3` |
| `%` | remainder | `7 % 2` | `1` |
| `**` | power | `2 ** 10` | `1024` |

`//` and `%` work as a pair. With 135 minutes, `135 // 60` gives the full hours and `135 % 60` gives the minutes that are left. `divmod(135, 60)` gives both at once.

```python
minutes = 135
hours = minutes // 60
rest = minutes % 60
print(hours, rest)
print(8 / 2, 7 // 2, -7 // 2)
print(2 + 3 * 4, (2 + 3) * 4)
```

Output:
```text
2 15
4.0 3 -4
14 20
```

Look at `-7 // 2`. The exact answer is -3.5, and `//` rounds **down**, towards minus infinity, so the result is -4 and not -3. Python then picks the remainder so that `a == (a // b) * b + a % b` holds, which makes `-7 % 2` equal to 1. This is different from C and Java.

Multiplication comes before addition, and power comes before both. When you are not sure, add parentheses. They cost nothing and help the reader.

### Names for values

The sign `=` does not mean "is equal to". It means "let this name stand for this value". A name may contain letters, digits and underscores, and may not start with a digit. Python cares about capital letters, so `total` and `Total` are different names. The custom is lower case with underscores, as in `unit_price`, and all capitals for a fixed setting, as in `MAX_USERS`.

`count += 1` is a short form of `count = count + 1`. The same works with the other operators, for example `total *= 2`.

To swap two names, write `a, b = b, a`. The right side is worked out completely before anything is assigned.

### Why 0.1 + 0.2 is not 0.3

A float is stored in base 2. The number one tenth has no exact form in base 2, just as one third has no exact form in base 10. So Python stores the nearest possible number, and small errors appear.

```python
import math
from decimal import Decimal

print(0.1 + 0.2)
print(0.1 + 0.2 == 0.3)
print(math.isclose(0.1 + 0.2, 0.3))
print(Decimal("0.10") + Decimal("0.20"))
print(round(2.5), round(3.5))
```

Output:
```text
0.30000000000000004
False
True
0.30
2 4
```

- Do not compare floats with `==`. Use `math.isclose`.
- For money, use whole cents in an int, or the `Decimal` type from the standard library. Give `Decimal` a string. `Decimal(0.1)` copies the error of the float.
- `round` sends an exact half to the nearest **even** number, so `round(2.5)` is 2. This keeps many roundings from all pushing in one direction.

This behavior is not a fault in Python. Almost every language uses the same kind of float.

### Converting between types

`int("42")` turns text into a number, and `str(42)` goes the other way. `int(3.9)` gives 3, because it cuts off the decimals and does not round. `int("3.9")` fails with a `ValueError`, since that text is not a whole number; use `float("3.9")` first.

In a long number you can write underscores to help the eye, as in `1_000_000`. Python ignores them.

### Working with single bits

An int is also a row of bits, and `bin(12)` shows them as `0b1100`. The operators `&` (and), `|` (or), `^` (one of the two) and `~` (invert) compare bits, and `<<` and `>>` move them. `n & 1` is 1 for an odd number, and `1 << 10` is 1024. You meet them in permissions, network code and some interview tasks. In daily code, do not confuse `&` with the word `and`, which joins conditions.

### Exercise

A machine prints 12 labels on a sheet. You need 100 labels. Print the number of full sheets, the number of labels that are left for the last sheet, and the total number of sheets to load. The result is `8 4 9`.

### Solution

```python
labels = 100
per_sheet = 12
full, rest = divmod(labels, per_sheet)
sheets = -(-labels // per_sheet)
print(full, rest, sheets)
```

Output:
```text
8 4 9
```

`//` rounds down. If you negate the number, round down and negate again, you have rounded up. `math.ceil(labels / per_sheet)` also works for numbers of a normal size.

### Key points

- `/` always gives a float, and `//` rounds down, also for negative numbers.
- Ints are exact and have no fixed limit. Floats are close, not exact.
- Compare floats with `math.isclose`, and use cents or `Decimal` for money.
- `round` rounds an exact half to the even neighbor.
- `int("3.9")` is an error, and `int(3.9)` is 3.

### Questions

Question: Why does 0.1 + 0.2 == 0.3 give False, and how do you compare such numbers?
Answer: Floats are stored in base 2, where 0.1 and 0.2 have no exact form, so each is a little off and the sum is slightly more than 0.3. I use math.isclose with a suitable tolerance. For money I avoid floats and use whole cents or Decimal.

Question: What is the result of -7 // 2 in Python, and why?
Answer: It is -4. Floor division rounds down towards minus infinity, not towards zero. The remainder follows the same rule, so -7 % 2 is 1.

Question: What happens when an int gets very large in Python?
Answer: It stays exact. Python ints use as much memory as they need, so there is no overflow. Very large ints are slower to calculate with, because the work grows with the number of digits.

Question: Why should you write Decimal("0.1") and not Decimal(0.1)?
Answer: The float 0.1 already carries a small error, and Decimal(0.1) copies that error exactly. From the string, Decimal gets precisely one tenth.

## Strings and f-strings
Text in Python has the type `str`, called a **string**. A string is a sequence of characters. It can hold any language and any symbol, because Python strings use Unicode, the standard that gives a number to every character.

You write a string between single or double quotes. Both mean the same. Choose the kind that is not inside your text, as in `"it's late"`. For text over several lines, use three quotes on each side.

A backslash starts an **escape**: `\n` is a new line, `\t` is a tab, `\"` is a quote and `\\` is one backslash. Put `r` before the string to switch escapes off, as in `r"C:\new"`. This is called a raw string, and it is useful for Windows paths and for patterns.

### Reaching the characters

Characters are numbered from zero. `word[0]` is the first one, and negative numbers count from the end, so `word[-1]` is the last one. `len(word)` gives the length, and `"py" in word` asks whether a piece of text is inside.

```python
word = "python"
print(word[0], word[-1], len(word))
print(word[0:2], word[2:])
print("th" in word)
print(word.upper(), word)
```

Output:
```text
p n 6
py thon
True
PYTHON python
```

`word[0:2]` is a **slice**. It takes the characters from position 0 up to, but not including, position 2. Slices come back in detail with lists.

The last line shows an important rule. A string is **immutable**: it never changes after it was made. `word.upper()` builds a new string and leaves `word` alone. Beginners often write `name.strip()` on its own line and wonder why nothing happened. You must keep the result: `name = name.strip()`.

### Useful string methods

A **method** is a function that belongs to a value. You call it with a dot.

| Method | What it gives back |
|---|---|
| `s.strip()` | the text without spaces and newlines at both ends |
| `s.lower()`, `s.upper()` | the text in one case |
| `s.replace("a", "b")` | every `a` replaced with `b` |
| `s.split(",")` | a list of the pieces between commas |
| `s.split()` | a list of words, split at any run of spaces |
| `",".join(parts)` | one string, with commas between the parts |
| `s.startswith("x")`, `s.endswith("x")` | True or False |
| `s.find("x")` | the first position, or -1 when missing |
| `s.count("x")` | how many times it appears |
| `s.removeprefix("x")` | the text without that start, if it has it |
| `s.isdigit()` | True when all characters are digits |

`join` looks backwards at first. The separator owns the method, and the list is the argument: `" and ".join(["tea", "milk"])` gives `"tea and milk"`. All parts must be strings.

`strip("abc")` does not remove the word "abc". It removes any of these characters from both ends. To remove a whole word, use `removeprefix` or `removesuffix`.

### Putting values into text

An **f-string** has the letter `f` before the quote. Inside braces you write any Python expression, and its value goes into the text. After a colon you can say how to show it.

```python
item = "Lamp"
price = 1249.5
share = 0.0725
print(f"{item} costs {price:.2f}")
print(f"{price:,.2f} and {share:.1%}")
print(f"[{item:<8}] [{item:>8}] [{7:03}]")
print(f"{price * 2 = }")
```

Output:
```text
Lamp costs 1249.50
1,249.50 and 7.2%
[Lamp    ] [    Lamp] [007]
price * 2 = 2499.0
```

- `.2f` shows two decimals, and `,` groups the thousands.
- `.1%` multiplies by 100 and adds a percent sign. The result is 7.2 and not 7.3, because the float 0.0725 is stored a little lower than it looks.
- `<8` and `>8` fill to eight characters, to the left or right. `03` fills with zeros.
- `{expression = }` prints the expression and its value, which is handy for a quick check.

To write a real brace in an f-string, double it: `{{`. You will also meet two older styles in old code, `"%s costs %d" % (item, 5)` and `"{} costs {}".format(item, 5)`. Read them, but write f-strings.

### Building long text

`+` joins two strings, and `"-" * 20` repeats one. In a loop that adds many pieces, collect them in a list and call `"".join(pieces)` at the end. Each `+` may copy all the text so far, so many additions can become slow.

Python has no separate type for one character. `"abc"[0]` is a string of length one. `ord("A")` gives the number of a character, 65, and `chr(65)` goes back.

### Exercise

You get the line `"  mina PATEL , 1200 "`. Print `Mina Patel      1,200.00`, with the name filled to 15 characters on the left side and the amount filled to 9 characters on the right side.

### Solution

```python
line = "  mina PATEL , 1200 "
name, amount = line.split(",")
name = name.strip().title()
print(f"{name:<15}{float(amount):>9,.2f}")
```

Output:
```text
Mina Patel      1,200.00
```

`split` gives two pieces, and each piece gets its own name. `float` ignores spaces around the number, so only the name needs `strip`.

### Key points

- Strings never change. Methods give back a new string that you must keep.
- `split` turns text into a list, and `separator.join(list)` turns it back.
- An f-string puts any expression into text, and a colon starts the format.
- To build long text from many pieces, collect them in a list and join once.

### Questions

Question: You call name.strip() but the spaces are still there. Why?
Answer: Strings are immutable, so strip cannot change the existing one. It returns a new string, and that result was thrown away. You need name = name.strip().

Question: Why is joining a list usually better than adding to a string in a loop?
Answer: Because strings are immutable, each addition can copy all the text that was built so far, and for n pieces the total work can grow with the square of n. join knows all the pieces, makes one string of the right size and copies each piece once.

Question: What does "www.example.com".strip("w.") do, and what should you use to remove "www." only?
Answer: strip treats its argument as a set of characters, not as a word, and removes any of them from both ends. Here it gives "example.com", but it would also eat a real letter w at the start of the name. removeprefix("www.") removes exactly that text once.

## Conditions and truth values
A program becomes useful when it can choose. The `if` statement runs a group of lines only when a condition is true.

```python
total = 72
if total >= 100:
    delivery = 0
elif total >= 50:
    delivery = 5
else:
    delivery = 9
print("Delivery:", delivery)
```

Output:
```text
Delivery: 5
```

Python tests the conditions from top to bottom and runs only the first group that fits. `elif` is short for "else if", and you may have as many as you like. `else` takes everything that is left. Both are optional. The order matters: if the test `total >= 50` stood first, a total of 200 would stop there and never reach the free delivery.

### Comparing values

The result of a comparison is a **bool**, a type with only two values: `True` and `False`.

| Operator | Question |
|---|---|
| `==`, `!=` | equal, not equal |
| `<`, `<=`, `>`, `>=` | smaller, larger |
| `in`, `not in` | is it inside this text or collection? |
| `is`, `is not` | is it the very same object? |

One `=` gives a name to a value, and two `==` compare. If you write `if total = 5:`, you get a `SyntaxError`, which saves you from a silent mistake that is famous in C.

You can chain comparisons as in mathematics: `18 <= age < 65` is true when both parts hold. Comparing a number with text using `<` raises a `TypeError`. Using `==` between them is allowed and gives `False`.

### Joining conditions

`and` is true when both sides are true. `or` is true when at least one side is. `not` turns the answer around. `not` is worked out first, then `and`, then `or`, so use parentheses when you mix them.

Python stops as soon as it knows the answer. This is called **short circuit**. In `count > 0 and total / count > 10`, the division never runs when `count` is zero. So the first half protects the second half, and the order is not a detail.

### What counts as true

An `if` accepts any value, not only a bool. These count as false:

- `False` and `None`
- zero of any number type
- everything empty: `""`, `[]`, `{}`, `()`, `set()`

All other values count as true, and that includes the text `"False"`, the text `"0"` and a list that holds one zero. So `if items:` is the common way to ask "is there anything in it?".

This is short, but it can hide a bug. Suppose `None` means "the user gave no discount", and `0` means "the discount is zero". `if discount:` treats both the same. When `None` has its own meaning, ask for it by name: `if discount is not None:`.

### and and or give back a value

`and` and `or` do not always give a bool. They give back the last operand that they looked at.

```python
print("" or "guest")
print("Mina" or "guest")
print(0 and 10)
print(None or 0 or [])

setting = 0
print(setting or 30)
print(30 if setting is None else setting)
```

Output:
```text
guest
Mina
0
[]
30
0
```

`name or "guest"` is a quick way to give a default. The last two lines show its trap. The setting was really 0, and `or` replaced it with 30. The last line uses a **conditional expression**: `value_if_true if condition else value_if_false`. It is an `if` that fits inside an expression. Use it for one simple choice, and a normal `if` for anything longer.

### Common mistakes

`if color == "red" or "blue":` is always true. Python reads it as `(color == "red") or ("blue")`, and a text that is not empty counts as true. Write `if color in ("red", "blue"):`.

Do not write `if ready == True:`. `if ready:` says the same and reads better.

`bool` is a kind of `int`, so `True + True` is 2. That allows `sum(...)` to count how many answers are true, which you will see often.

### Exercise

A cinema ticket costs 12. Children under 6 are free, people under 18 or from 65 pay 8. Keep an age in `age` and print the price. For 5, 17, 40 and 65 the prices are 0, 8, 12 and 8. Use one chain of `if`, `elif` and `else`.

### Solution

```python
for age in [5, 17, 40, 65]:
    if age < 6:
        price = 0
    elif age < 18 or age >= 65:
        price = 8
    else:
        price = 12
    print(age, price)
```

Output:
```text
5 0
17 8
40 12
65 8
```

The `for` line runs the test once for each age; the next lesson explains it. The youngest group has to be tested first, because a child of 5 is also under 18.

### Key points

- Only the first true branch of an `if` chain runs, so the order of the tests matters.
- Empty collections, empty text, zero, `None` and `False` count as false. Everything else is true.
- `and` and `or` stop early and give back one of their operands.
- Use `is None` when zero or empty text is a valid value.
- `x == "a" or "b"` is always true. Use `x in ("a", "b")`.

### Questions

Question: Which values count as false in an if statement?
Answer: False, None, zero of any number type, and empty strings and collections. An object of your own class counts as true unless the class says otherwise with __bool__ or __len__. Everything else, including the string "False", is true.

Question: What does the expression name or "guest" give back, and when is this pattern a bug?
Answer: It gives name when name counts as true, and otherwise "guest". It is a bug when a value that counts as false is valid, for example a limit of 0 that gets replaced by a default. Then test with is None.

Question: What is short circuit evaluation, and how is it useful?
Answer: and stops at the first false operand, and or stops at the first true one, so the rest is not evaluated. It lets you guard a risky step, as in items and items[0] == "x", where an empty list never reaches the index.

Question: Why is if color == "red" or "blue" always true?
Answer: The comparison ends at the or. The right operand is just the string "blue", which is not empty and so counts as true. The correct test is color in ("red", "blue").

## Loops with for, while and range
A loop repeats lines, so that you do not write them again. Python has two kinds. A `for` loop goes through a group of values, one at a time. A `while` loop repeats as long as a condition is true.

```python
prices = [12, 30, 7]
total = 0
for price in prices:
    total += price
    print("after", price, "the total is", total)
print("total", total)
```

Output:
```text
after 12 the total is 12
after 30 the total is 42
after 7 the total is 49
total 49
```

`[12, 30, 7]` is a list, which is a row of values. On each turn, `price` stands for the next value, and the indented lines run. When the values are finished, the program goes on below. You do not need to count positions, and you cannot go past the end by mistake. A `for` loop also works on the characters of a string, the lines of a file and many other things.

### Counting with range

`range(5)` produces 0, 1, 2, 3 and 4. It starts at 0 and stops **before** 5, so it gives exactly 5 values. `range(2, 6)` gives 2 to 5, and `range(10, 0, -3)` gives 10, 7, 4 and 1. A range does not store its numbers. It works them out when asked, so `range(1_000_000_000)` takes almost no memory.

Often you need the value and its position. Do not write `for i in range(len(names))` and then `names[i]`. `enumerate` gives both. To go through two groups side by side, use `zip`.

```python
names = ["Mina", "Omar", "Lena"]
scores = [81, 67, 90]
for place, name in enumerate(names, start=1):
    print(place, name)
for name, score in zip(names, scores):
    print(name, score)
```

Output:
```text
1 Mina
2 Omar
3 Lena
Mina 81
Omar 67
Lena 90
```

`zip` stops at the end of the shorter group and says nothing. If both must have the same length, write `zip(names, scores, strict=True)`, and a difference raises a `ValueError`. That option exists since Python 3.10.

### Repeating with while

Use `while` when you do not know how many turns you need.

```python
debt = 500
months = 0
while debt > 0:
    debt = debt * 101 // 100 - 120
    months += 1
print("paid after", months, "months")
```

Output:
```text
paid after 5 months
```

Something inside the loop must move the condition towards false. If nothing does, the loop never ends. Press Ctrl and C to stop such a program.

### Leaving early

- `break` leaves the loop at once.
- `continue` skips the rest of this turn and goes on with the next value.
- `else` after a loop runs only when the loop ended without `break`.

The `else` part surprises people. It fits one job well: searching. If you find the thing, you `break`. If you never break, `else` handles "not found".

```python
stock = {"pen": 4, "bag": 0, "lamp": 2}
for name in ["bag", "clock", "lamp"]:
    if name not in stock:
        continue
    if stock[name] > 0:
        print("first in stock:", name)
        break
else:
    print("nothing in stock")
```

Output:
```text
first in stock: lamp
```

`stock` is a dictionary, which connects each name to a number. The loop skips the clock because the shop does not sell it, passes the bag because there are none, and stops at the lamp.

### A trap: changing the list you loop over

If you remove items from a list while a `for` loop goes through it, the later items move one place to the left, and the loop skips some of them. Do not do it. Build a new list with the items that you want to keep, or loop over a copy.

```python
numbers = [2, 4, 6, 7]
for number in numbers:
    if number % 2 == 0:
        numbers.remove(number)
print(numbers)
```

Output:
```text
[4, 7]
```

The 4 is still there. After the 2 was removed, the 4 moved to position 0, and the loop went on with position 1.

### Exercise

A shop sold `[14, 9, 21, 3, 17]` pieces in five days. Print the number of the first day on which the total reached 40 or more, and the total at that moment. Count days from 1. The result is `3 44`. If the total never reaches 40, print `not reached`.

### Solution

```python
total = 0
for day, sold in enumerate([14, 9, 21, 3, 17], start=1):
    total += sold
    if total >= 40:
        print(day, total)
        break
else:
    print("not reached")
```

Output:
```text
3 44
```

`enumerate` counts the days, `break` stops at the first match, and `else` covers the case without a match.

### Key points

- `for` goes through values. `while` repeats until a condition becomes false.
- `range(a, b)` includes `a` and leaves out `b`.
- Use `enumerate` for positions and `zip` for two groups at once.
- The `else` of a loop runs only when no `break` happened.
- Never add or remove items in the list that you are looping over.

### Questions

Question: When does the else part of a for loop run?
Answer: It runs when the loop finishes all its values without a break. It is useful for a search, where break means found and else means not found. It also runs when there were no values at all.

Question: What goes wrong when you remove items from a list while looping over it?
Answer: The loop keeps a position. After a removal the later items move left, so the next item takes the place that was just visited and is skipped. Build a new list with the items to keep, or loop over a copy.

Question: What does zip do when its inputs have different lengths?
Answer: It stops at the shortest one and drops the rest without an error. Since Python 3.10 you can pass strict=True to get a ValueError instead. If you want to continue to the longest one, use itertools.zip_longest.

Question: Does range(10**9) create a billion numbers in memory?
Answer: No. A range stores only the start, stop and step, and works out each number when it is asked for. Turning it into a list would create all of them.
