---
title: Errors, files and data formats
level: basic
---

## Tracebacks and handling exceptions
Things go wrong while a program runs: a file is missing, a user types letters where you expect a number, a network is down. In Python such an event is an **exception**. It is an object that describes the problem. When it appears, the normal flow stops, and Python leaves one function after another until some code handles it. If nobody does, the program ends with a traceback.

### Reading a traceback

```text
Traceback (most recent call last):
  File "shop.py", line 9, in <module>
    print(average(orders))
          ~~~~~~~^^^^^^^^
  File "shop.py", line 5, in average
    return sum(numbers) / len(numbers)
           ~~~~~~~~~~~~~^~~~~~~~~~~~~~
ZeroDivisionError: division by zero
```

Read it from the bottom. The last line has the type of the error and a message. The lines above show the path to it: `average` failed at line 5, and it was called from line 9. The deepest call is last. When the last file belongs to a library, go up until you find the first line of your own code. Usually the wrong value came from there.

### try and except

```python
def read_count(text):
    try:
        number = int(text)
    except ValueError:
        print("not a number:", text)
        return 0
    return number


print(read_count("12"))
print(read_count("twelve"))
```

Output:
```text
12
not a number: twelve
0
```

Python runs the lines under `try`. If a `ValueError` appears, it stops there and runs the `except` part. Any other error is not caught and continues upwards. If no error appears, the `except` part is skipped.

These are the ones you will meet most.

| Exception | Typical cause |
|---|---|
| `ValueError` | right type, impossible value: `int("x")` |
| `TypeError` | wrong type: `"a" + 1`, or wrong arguments in a call |
| `KeyError`, `IndexError` | no such key, no such position |
| `AttributeError` | no such attribute, often on `None` |
| `NameError` | the name is not known here |
| `FileNotFoundError`, `PermissionError` | the file is missing or closed to you |
| `ZeroDivisionError` | division by zero |
| `TimeoutError`, `ConnectionError` | network trouble |

Exceptions form a family tree. `FileNotFoundError` is a kind of `OSError`, and nearly all of them are a kind of `Exception`. `except OSError` therefore also catches a missing file. Python takes the first `except` that fits, so put the more exact one first. You can name several in one line: `except (KeyError, IndexError):`.

### else and finally

```python
def share(total, people):
    try:
        part = total / people
    except ZeroDivisionError as error:
        print("problem:", error)
    else:
        print("each gets", part)
    finally:
        print("done")


share(12, 4)
share(12, 0)
```

Output:
```text
each gets 3.0
done
problem: division by zero
done
```

- `as error` gives the exception object a name. `str(error)` is the message.
- `else` runs only when no exception appeared. It keeps the `try` part small.
- `finally` runs always: after success, after an error, and even when a `return` leaves the function. Use it to clean up. For files and locks, the `with` statement does this for you.

### Catch little, and only what you can handle

The worst line in Python is this one:

```python
try:
    save(order)
except:
    pass
```

`pass` means "do nothing". So this code hides everything: a missing file, a spelling mistake in a name, even the key press that should stop the program. The order is lost, and nobody knows. Follow three rules.

- Name the exact exception that you expect.
- Put only the line that can fail inside `try`. In a long block, you may catch an error from a line that you did not think of.
- Handle it only if you can do something useful: try again, use a default, or tell the user. Otherwise let it go up. A clear crash is better than wrong data.

At the outer edge of a program, such as the main loop of a server, `except Exception` is acceptable, if you log the full traceback. A bare `except:` also catches `KeyboardInterrupt` and `SystemExit`, which must be able to stop the program.

### Asking first or trying first

You can test before you act (`if key in d:`) or act and handle the error. Python programmers often prefer the second style, "easier to ask forgiveness than permission". It is safer when the world can change between the test and the action. If you ask whether a file exists and then open it, another program may delete it in between.

### Exercise

Write `total(texts)`. It adds the numbers in a list of strings, skips what is not a number, and returns the sum and the number of skipped items. `total(["4", "x", "7", ""])` gives `(11, 2)`.

### Solution

```python
def total(texts):
    result = skipped = 0
    for text in texts:
        try:
            number = int(text)
        except ValueError:
            skipped += 1
        else:
            result += number
    return result, skipped


print(total(["4", "x", "7", ""]))
```

Output:
```text
(11, 2)
```

The `try` is inside the loop. Around the loop, the first bad text would end the whole sum.

### Key points

- Read a traceback from the bottom: the error first, then the path to it.
- Catch the exact exception, around the smallest possible part.
- `else` runs when nothing failed, and `finally` runs always.
- A bare `except: pass` hides bugs and even blocks Ctrl and C.
- Trying and handling the error is safer than testing first when things can change in between.

### Questions

Question: What is the difference between else and finally in a try statement?
Answer: else runs only when the try part finished without an exception. finally always runs, after success, after an error and also when the function returns early. I use finally for cleanup and else to keep the try part small.

Question: Why is a bare except a bad idea?
Answer: It catches everything, including typing mistakes in my own code, KeyboardInterrupt and SystemExit. Problems disappear without a trace, and the program goes on with wrong data. I name the exceptions I expect, and at the top level I use except Exception with logging.

Question: What does EAFP mean, and when does it help?
Answer: It stands for "easier to ask forgiveness than permission": do the action and handle the exception. It avoids a gap between a check and the action, for example when a file can disappear after I tested that it exists. A check first is fine when failure is common and the check is simple and safe.

Question: In which order do you write several except parts?
Answer: From the most exact to the most general, because Python takes the first one that fits. If except OSError stood before except FileNotFoundError, the second one would never run.

## Raising errors and your own exceptions
So far you handled errors that Python made. Your own functions should also refuse to work with impossible input. The statement for this is `raise`.

```python
def withdraw(balance, amount):
    if amount <= 0:
        raise ValueError(f"amount must be positive, got {amount}")
    if amount > balance:
        raise ValueError(f"cannot take {amount} from {balance}")
    return balance - amount


print(withdraw(100, 30))
try:
    withdraw(100, 500)
except ValueError as error:
    print("refused:", error)
```

Output:
```text
70
refused: cannot take 500 from 100
```

Why not return `None` or -1? Because the caller can forget to check, and then a wrong number travels through the program. An exception cannot be ignored by accident. It also keeps the normal path simple, since the caller handles problems in one place.

A good message says what was wrong and shows the value. "Invalid input" helps nobody at three in the morning. Leave out passwords and personal data, because messages end up in log files.

Raise a built-in type when one fits: `ValueError` for a bad value, `TypeError` for a wrong type, `KeyError` or `LookupError` for something missing.

### Your own exception types

When callers need to tell your errors apart from others, define a class. It can be two lines long. Classes come in the next chapter; here it is enough to know that the name in parentheses is the parent.

```python
class ShopError(Exception):
    """Base class for all errors of the shop."""


class OutOfStock(ShopError):
    def __init__(self, item, wanted, left):
        super().__init__(f"{item}: wanted {wanted}, only {left} left")
        self.item = item
        self.left = left


try:
    raise OutOfStock("lamp", 5, 2)
except ShopError as error:
    print(type(error).__name__, "|", error, "|", error.left)
```

Output:
```text
OutOfStock | lamp: wanted 5, only 2 left | 2
```

`super().__init__(...)` hands the message to the parent, so that `str(error)` works. The other attributes let the program react without reading the text of the message. One **base class** for your package lets users write `except ShopError` for everything that you raise on purpose. Always derive from `Exception`, not from `BaseException`, which is meant for things like `KeyboardInterrupt`.

### Passing an error on

Inside `except`, a bare `raise` sends the same error further up with its full traceback. Use it when you only want to note something and not solve the problem.

Often you want to turn a technical error into one that fits your program. Then write `raise ... from error`. The new exception keeps the old one as its cause, and the traceback shows both.

```python
class ConfigError(Exception):
    pass


def read_port(settings):
    try:
        return int(settings["port"])
    except KeyError as error:
        raise ConfigError("the setting 'port' is missing") from error
    except ValueError as error:
        raise ConfigError("'port' must be a whole number") from error


for settings in [{"port": "80"}, {}, {"port": "web"}]:
    try:
        print(read_port(settings))
    except ConfigError as error:
        print(error, "/ cause:", type(error.__cause__).__name__)
```

Output:
```text
80
the setting 'port' is missing / cause: KeyError
'port' must be a whole number / cause: ValueError
```

If you raise a new error inside `except` without `from`, Python still shows the first one, with the words "During handling of the above exception, another exception occurred". That reads like a second accident. `from error` says that the change was on purpose. `from None` hides the old one.

### What assert is for

`assert len(rows) > 0, "no rows"` raises an `AssertionError` if the condition is false. It states something that must be true if your code is right. It is a tool to find your own mistakes, and tests use it. Do not use it to check users, files or requests: when Python runs with the option `-O`, all assert statements are removed.

### Several errors at once

When jobs run at the same time, more than one can fail. Since Python 3.11 an `ExceptionGroup` can hold several exceptions, and `except*` handles the ones of a given type. You will see it with asyncio. For a form with many fields, a simple list of messages in one exception is usually enough. It lets the user fix everything in one go.

### Exercise

Write `parse_age(text)`. It returns an int from 0 to 130. For text that is not a number, and for a number outside the range, it raises your own `AgeError` with a helpful message. For the first case, keep the original error as the cause.

### Solution

```python
class AgeError(Exception):
    pass


def parse_age(text):
    try:
        age = int(text)
    except ValueError as error:
        raise AgeError(f"not a number: {text!r}") from error
    if not 0 <= age <= 130:
        raise AgeError(f"age must be from 0 to 130, got {age}")
    return age


for text in ["42", "old", "900"]:
    try:
        print(parse_age(text))
    except AgeError as error:
        print("AgeError:", error)
```

Output:
```text
42
AgeError: not a number: 'old'
AgeError: age must be from 0 to 130, got 900
```

`!r` in an f-string shows the value with quotes, so that spaces and empty text are visible in the message.

### Key points

- Raise an exception for bad input, and put the bad value in the message.
- One base class for your package lets callers catch all your errors together.
- `raise NewError(...) from error` keeps the cause, and a bare `raise` passes the same error on.
- `assert` finds bugs in your code. It is not a check for input, because `-O` removes it.

### Questions

Question: What does raise X from error do?
Answer: It raises X and stores the original exception as its __cause__. The traceback shows both and says that one was the direct cause of the other. It lets me show callers an error in the language of my program without losing the technical detail.

Question: Why should you not check user input with assert?
Answer: assert statements are removed when Python runs with -O, so the check would vanish in that setup. They are also meant for conditions that can be false only if my code has a bug. For input I raise a ValueError or my own exception.

Question: Why define a base exception class for a library?
Answer: Users can then catch everything that the library raises on purpose with one except line, and still tell the subclasses apart when they need to. Errors that come from bugs, such as a TypeError, stay visible because they are not part of that family.

Question: When do you use a bare raise?
Answer: Inside an except part, when I want to do something small, such as logging or undoing a step, and then let the same exception continue. It keeps the original traceback.

## Files, paths and text encodings
Data that should live longer than the program goes into a file. In Python you handle the place of a file with `pathlib` and its content with `open`.

```python
from pathlib import Path

folder = Path("reports")
folder.mkdir(exist_ok=True)
file = folder / "june.txt"

with file.open("w", encoding="utf-8") as out:
    out.write("lamp 4\n")
    out.write("pen 120\n")

with file.open(encoding="utf-8") as source:
    for number, line in enumerate(source, start=1):
        print(number, line.rstrip("\n"))
```

Output:
```text
1 lamp 4
2 pen 120
```

- `folder / "june.txt"` joins two parts of a path with the right separator for the system.
- `with` closes the file at the end of the block, also when an error happens. An open file that is never closed may lose its last lines, because Python collects writes in memory first.
- A loop over a file gives one line at a time, so a file of many gigabytes needs little memory. `read()` loads everything at once, which is fine for small files. Each line still has its `\n` at the end.
- `write` does not add a new line by itself.

### The modes

| Mode | Meaning |
|---|---|
| `"r"` | read (the default), the file must exist |
| `"w"` | write, **empties** an existing file at once |
| `"a"` | add at the end |
| `"x"` | create, and fail if the file exists |
| add `"b"` | bytes instead of text: `"rb"`, `"wb"` |
| add `"+"` | read and write |

The mode `"w"` destroys the old content the moment the file is opened. If the program then crashes, both versions are gone. For important files, write to a new file next to the old one and then call `new.replace(old)`, which swaps them in one step on the same disk.

### Working with paths

`Path` objects have the tools you need: `file.exists()`, `file.name`, `file.stem` (the name without the ending), `file.suffix`, `file.parent`, `file.stat().st_size`, `file.unlink()` to delete. For small files, `file.read_text(encoding="utf-8")` and `file.write_text(...)` do it in one call. `folder.glob("*.txt")` finds files by a pattern, and `folder.rglob("*.txt")` also looks in the folders below. The order of the results is not fixed, so sort them.

A relative path starts from the folder where the program was **started**, not from the folder of the script. That explains many cases of `FileNotFoundError`. `Path(__file__).parent` is the folder of the current file.

### Text and bytes

A disk stores only **bytes**, which are numbers from 0 to 255. Text must be turned into bytes and back, and the rule for that is an **encoding**. UTF-8 is the standard today. It uses one byte for English letters and two to four for everything else.

```python
word = "caf\u00e9"
data = word.encode("utf-8")
print(len(word), len(data), data)
print(data.decode("utf-8") == word)
print(len(data.decode("latin-1")))
try:
    b"\xe9".decode("utf-8")
except UnicodeDecodeError as error:
    print(type(error).__name__)
```

Output:
```text
4 5 b'caf\xc3\xa9'
True
5
UnicodeDecodeError
```

The text has 4 characters and 5 bytes, because the last letter needs two. `str` and `bytes` are different types, and you cannot join them without a conversion. Reading with the wrong encoding gives either an error or silent nonsense, like the 5 characters in the third line. So decode when data enters your program, work with `str` inside, and encode when it leaves.

Always write `encoding="utf-8"`. Without it, many versions of Python use a setting of the operating system, and a program that works on Linux breaks on a Windows computer.

> Never build a path from user input without a check. A name like `../../etc/passwd` leaves your folder. Call `resolve()` on the path and test it with `is_relative_to(folder)`.

### Exercise

Write a file `log.txt` with the lines `ok start`, `error disk`, `ok save` and `error net`. Then read it line by line and copy only the lines that start with `error` to `errors.txt`. Print the content of the new file.

### Solution

```python
from pathlib import Path

log = Path("log.txt")
log.write_text("ok start\nerror disk\nok save\nerror net\n", encoding="utf-8")
errors = Path("errors.txt")
with (
    log.open(encoding="utf-8") as source,
    errors.open("w", encoding="utf-8") as out,
):
    for line in source:
        if line.startswith("error"):
            out.write(line)
print(errors.read_text(encoding="utf-8"), end="")
```

Output:
```text
error disk
error net
```

One `with` can open both files. Each line keeps its own `\n`, so nothing has to be added.

### Key points

- Open files with `with`, so that they are closed in every case.
- Loop over a file to read it line by line without loading it all.
- Mode `"w"` empties the file at once. Write to a second file and `replace` for safety.
- Text in memory is `str`, and data on disk or in the network is `bytes`. An encoding connects them.
- Always pass `encoding="utf-8"`.

### Questions

Question: Why do you open files with a with statement?
Answer: It closes the file when the block ends, whether normally, by return or by an exception. Closing also writes the data that is still waiting in memory. Without it, I would need try and finally for the same safety.

Question: How do you process a text file of 20 GB?
Answer: I loop over the file object, which gives one line at a time, and keep only the results I need. read() and readlines() would load the whole file into memory.

Question: What is the difference between str and bytes?
Answer: str is a sequence of Unicode characters, and bytes is a sequence of numbers from 0 to 255. encode turns text into bytes with an encoding such as UTF-8, and decode goes back. Files and networks carry bytes, so the encoding must be known on both sides.

Question: A script opens data.txt and works on your machine, but fails with FileNotFoundError as a scheduled job. Why?
Answer: A relative path starts from the current folder of the process, and the scheduler starts the job from another folder. I build the path from Path(__file__).parent or pass an absolute path as a setting.

## JSON, CSV and other data formats
Programs exchange data as text in an agreed form. Two forms are everywhere. JSON is used by web services and settings files. CSV is used for tables from spreadsheets and databases.

### JSON

JSON looks almost like Python. `json.dumps` turns objects into text, and `json.loads` turns text into objects. The "s" stands for string. `json.dump` and `json.load`, without the "s", work directly with an open file.

```python
import json

order = {"id": 7, "paid": True, "note": None, "items": [("lamp", 2)]}
text = json.dumps(order)
print(text)
back = json.loads(text)
print(back["items"], back == order)
print(json.dumps({"b": 1, 2: "x"}, indent=2, sort_keys=False))
```

Output:
```text
{"id": 7, "paid": true, "note": null, "items": [["lamp", 2]]}
[['lamp', 2]] False
{
  "b": 1,
  "2": "x"
}
```

Compare the two sides carefully. JSON has fewer types than Python.

| Python | JSON | Back in Python |
|---|---|---|
| dict | object | dict, and all keys are strings |
| list, tuple | array | list |
| str | string | str |
| int, float | number | int or float |
| True, False, None | true, false, null | the same |
| datetime, set, Decimal | not possible | convert them yourself |

So a tuple comes back as a list, and the key `2` became `"2"`. A `datetime` or a set raises a `TypeError`. Convert it before, for example with `moment.isoformat()`, or give `dumps` a function that knows what to do with other types: `json.dumps(data, default=str)`.

Bad JSON raises `json.JSONDecodeError`, which is a kind of `ValueError`. The message has the line and the column. Common causes are single quotes and a comma after the last item, both of which JSON forbids.

Data from outside may be valid JSON and still wrong: a missing key, or text where you expect a number. Check it right after loading.

### CSV

A CSV file has one record on each line, with commas between the fields. Do not read it with `line.split(",")`. A field may contain a comma or even a new line inside quotes. The `csv` module knows the rules.

```python
import csv
import io

text = 'name,city,amount\n"Rao, Mina",Pune,120\nOmar,Oslo,80\n'
total = 0
for row in csv.DictReader(io.StringIO(text)):
    total += int(row["amount"])
    print(row["name"], "|", row["city"])
print(total)

out = io.StringIO()
writer = csv.writer(out, lineterminator="\n")
writer.writerow(["name", "note"])
writer.writerow(["Lena", 'says "hi", often'])
print(out.getvalue(), end="")
```

Output:
```text
Rao, Mina | Pune
Omar | Oslo
200
name,note
Lena,"says ""hi"", often"
```

`io.StringIO` is a file that lives in memory, which is useful in tests. With a real file, write `open(path, newline="", encoding="utf-8")`. The empty `newline` lets the module handle line ends itself. Without it, Windows shows empty lines between the rows.

`DictReader` uses the first line as names, so you read `row["amount"]` and not `row[2]`. Every value is a string, because CSV has no types. Forgetting `int(...)` leads to a surprise: `"9" > "80"` is true for text.

Some spreadsheet programs save CSV with a hidden mark at the start of the file. Then the first column seems to be called `"\ufeffname"`. Open the file with `encoding="utf-8-sig"`, which removes the mark.

### Other formats

- **TOML** is a readable format for settings, used in `pyproject.toml`. `tomllib` in the standard library reads it since Python 3.11, from a file opened in binary mode.
- **YAML** needs a package. With the common PyYAML, use `yaml.safe_load`, because the unsafe loaders can create arbitrary objects and run code.
- **SQLite**, through `sqlite3`, is a complete small database in one file. When you need to search, update or connect data, it is better than a large JSON file.
- **pickle** saves almost any Python object, but only Python can read it, and loading a pickle can run any code that is hidden in it.

> Never call `pickle.load` on data that came from outside. It is the same as running a program from a stranger. Use JSON.

### Exercise

You receive the CSV text `item,price\nlamp,25\npen,two\nbag,40\n`. Turn it into JSON: a list of objects with a numeric price. Rows with a bad price go into a second list with only their names. Print both lists as JSON on one line each.

### Solution

```python
import csv
import io
import json

text = "item,price\nlamp,25\npen,two\nbag,40\n"
good, bad = [], []
for row in csv.DictReader(io.StringIO(text)):
    try:
        row["price"] = int(row["price"])
    except ValueError:
        bad.append(row["item"])
    else:
        good.append(row)
print(json.dumps(good))
print(json.dumps(bad))
```

Output:
```text
[{"item": "lamp", "price": 25}, {"item": "bag", "price": 40}]
["pen"]
```

The bad row is reported and not lost. A program that silently drops rows is hard to trust.

### Key points

- `loads` and `dumps` work with strings, and `load` and `dump` with files.
- JSON turns tuples into lists and all keys into strings, and it has no type for dates.
- Read CSV with the `csv` module, never with `split(",")`, and convert the strings yourself.
- Never load a pickle from a source that you do not control.

### Questions

Question: What changes when you save a Python dict as JSON and load it again?
Answer: Tuples come back as lists, and keys that were numbers come back as strings. Types that JSON does not know, such as datetime, set and Decimal, raise a TypeError unless I convert them, for example with the default argument of dumps.

Question: Why is line.split(",") a wrong way to read CSV?
Answer: A field may contain commas, quotes or line breaks when it is quoted. The csv module follows these rules, and split does not, so columns move for exactly those rows. It often works in tests and fails with real data.

Question: What is dangerous about pickle?
Answer: A pickle can contain instructions that call any function while it is loaded, so opening one from an untrusted source can run the code of an attacker. It is also tied to Python and to the versions of my classes. For exchange I use JSON or another plain data format.

Question: You sort rows from a CSV file by amount, and 9 comes after 80. What happened?
Answer: The csv module gives all fields as strings, and strings compare character by character, so "9" is larger than "80". I convert the amount with int or Decimal when I read the row.
