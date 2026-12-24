---
title: The standard library in daily work
level: intermediate
---

## Counter, defaultdict, deque, heapq and bisect
You can do a lot with lists and dicts. The standard library adds a few containers and helpers that make common jobs shorter and faster. Interviewers like them, because the right one often turns a slow solution into a fast one.

### Counter

`Counter` is a dict for counting. A missing key counts as 0, and it can list the most common items.

```python
from collections import Counter

votes = Counter(["tea", "milk", "tea", "rice", "tea", "milk"])
print(votes["tea"], votes["cake"])
print(votes.most_common(2))
votes.update(["rice", "rice"])
print(votes["rice"], votes.total())
print(Counter("listen") == Counter("silent"))
print(Counter(a=3, b=1) - Counter(a=1, b=2))
```

Output:
```text
3 0
[('tea', 3), ('milk', 2)]
3 8
True
Counter({'a': 2})
```

Comparing two counters tells you if two words are made of the same letters. Subtracting drops everything that is not positive, which answers "do I have enough of each part?".

### defaultdict

`defaultdict(list)` creates a value the first time a key is used. You give it a function without arguments, such as `list`, `set` or `int`.

```python
from collections import defaultdict

orders = [("Mina", 5), ("Omar", 7), ("Mina", 2)]
by_name = defaultdict(list)
for name, amount in orders:
    by_name[name].append(amount)
print(dict(by_name))
print("Lena" in by_name, by_name["Lena"], "Lena" in by_name)
```

Output:
```text
{'Mina': [5, 2], 'Omar': [7]}
False [] True
```

Look at the last line. Only **reading** `by_name["Lena"]` created an entry. When you just want to look, use `get` or `in`. Turn it into a normal dict before you hand it to other code.

### deque

A `deque` ("deck") is a row that is fast at **both** ends. A list is slow at the front, because all other items must move.

- `append` and `pop` work at the right, `appendleft` and `popleft` at the left.
- `deque(maxlen=100)` keeps the last 100 items and drops the oldest by itself. That is perfect for "the last lines of a log".
- Reading in the middle of a long deque is slow, so it is not a replacement for a list.

Use it for queues and for searching a graph level by level.

### heapq

You need the smallest item again and again, while new items arrive. Sorting each time is wasteful. A **heap** keeps a list in a half-sorted order, in which the smallest item is always at position 0. Adding and removing take time that grows with the logarithm of the size: about 20 steps for a million items.

```python
import heapq

jobs = []
heapq.heappush(jobs, (2, "send mail"))
heapq.heappush(jobs, (1, "fix server"))
heapq.heappush(jobs, (3, "write report"))
print(heapq.heappop(jobs))
print(jobs[0])
print(heapq.nlargest(2, [4, 11, 7, 9]))
print(list(heapq.merge([1, 5, 9], [2, 6])))
```

Output:
```text
(1, 'fix server')
(2, 'send mail')
[11, 9]
[1, 2, 5, 6, 9]
```

Tuples are compared from the left, so the priority comes first. If two priorities are equal, Python compares the next part, and that fails for objects without `<`. Put a counter in between: `(priority, number, job)`. For the largest item first, store negative numbers. Python 3.14 also has functions for this, such as `heappush_max`.

A heap is not a sorted list. Only the first item is sure to be in its right place.

### bisect

In a **sorted** list you can find a place by halving the range again and again. A million items need about 20 steps.

```python
from bisect import bisect_right, insort

limits = [60, 70, 80, 90]
grades = "FDCBA"
print([grades[bisect_right(limits, score)] for score in [55, 60, 79, 95]])

times = [3, 8, 15]
insort(times, 10)
print(times)
```

Output:
```text
['F', 'D', 'C', 'A']
[3, 8, 10, 15]
```

`bisect_left` gives the place before equal items, and `bisect_right` the place after them. If the list is not sorted, the answer is wrong, and there is no error. `insort` finds the place quickly but must still move the later items, so many inserts into a long list are slow.

### Which one?

| Task | Tool | Cost of one step |
|---|---|---|
| count things, top n | `Counter` | constant |
| group things by a key | `defaultdict(list)` | constant |
| queue, or the last n items | `deque` | constant |
| always take the smallest | `heapq` | logarithm of n |
| search in sorted data | `bisect` | logarithm of n |

### Exercise

You get a stream of page views as a list, such as `["home", "cart", "home", "help", "cart", "home"]`. Print the two most visited pages with their numbers. Then print the last three views, without keeping the whole stream in memory.

### Solution

```python
from collections import Counter, deque

views = iter(["home", "cart", "home", "help", "cart", "home"])
counts = Counter()
latest = deque(maxlen=3)
for page in views:
    counts[page] += 1
    latest.append(page)
print(counts.most_common(2))
print(list(latest))
```

Output:
```text
[('home', 3), ('cart', 2)]
['help', 'cart', 'home']
```

`counts[page] += 1` works for a new page because a missing key counts as 0. The deque never holds more than three items.

### Key points

- `Counter` counts, gives 0 for missing keys, and has `most_common`.
- `defaultdict` creates a value when a missing key is read, so do not use reading as a test.
- `deque` is fast at both ends, and `maxlen` keeps only the latest items.
- `heapq` gives the smallest item in logarithmic time, and `bisect` searches a sorted list.

### Questions

Question: How do you find the 10 largest numbers in a stream of a billion?
Answer: I keep a heap of 10 numbers with the smallest at the top. For each new number that is larger than the top, I replace the top. That needs memory for 10 numbers, and each step costs about log 10. heapq.nlargest(10, stream) does this for me.

Question: What is the danger of reading a missing key in a defaultdict?
Answer: Reading creates the key with a default value. So a test such as if d[key]: fills the dict with empty entries, and loops and lengths change. I test with key in d or use get.

Question: Why is a deque better than a list for a queue?
Answer: list.pop(0) moves all remaining items, so each removal costs time that grows with the length. deque.popleft takes constant time. The price is slower access in the middle.

Question: You push (priority, task) tuples to a heap and sometimes get a TypeError. Why?
Answer: When two priorities are equal, Python compares the tasks, and these objects have no order. I add a counter as the second part, so the comparison always ends there, and equal priorities come out in the order in which they were added.

## Dates, times and time zones
Code with dates looks easy and fails twice a year. The reason is almost always the same: somebody mixed up a moment in time with what a clock on a wall shows.

### The types

`datetime` has `date` (a day), `time` (a clock time), `datetime` (both) and `timedelta` (a length of time). They cannot change, and you can calculate with them.

```python
from datetime import date, datetime, timedelta

start = date(2026, 2, 27)
print(start + timedelta(days=3))
print((date(2026, 12, 31) - start).days)
print(start.isoformat(), start.strftime("%d/%m/%Y"), start.weekday())

meeting = datetime.strptime("05.03.2026 14:30", "%d.%m.%Y %H:%M")
print(meeting)
print(datetime.fromisoformat("2026-03-05T14:30:00") == meeting)
print(timedelta(days=1, hours=2).total_seconds())
```

Output:
```text
2026-03-02
307
2026-02-27 27/02/2026 4
2026-03-05 14:30:00
True
93600.0
```

`strftime` turns a date into text by a pattern, and `strptime` reads text by a pattern. Remember **f** for format and **p** for parse. `weekday()` counts from Monday as 0. The form `2026-03-05T14:30:00` is the ISO format. Use it in files and between programs: it is clear, and it sorts correctly as text.

`timedelta` knows days and seconds, but no months, because months have different lengths. "One month later" is a decision that you must make: what is one month after 31 January?

Use `.total_seconds()` for a length in seconds. `.seconds` gives only the part that is left after full days, 7200 in the example.

### Naive and aware

A `datetime` without a time zone is called **naive**. It says "14:30" but not where. With a time zone it is **aware**, and then it means one exact moment.

```python
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

moment = datetime(2026, 7, 1, 12, 0, tzinfo=timezone.utc)
print(moment.astimezone(ZoneInfo("Asia/Kolkata")))
print(moment.astimezone(ZoneInfo("America/New_York")))
try:
    moment < datetime(2026, 7, 1)
except TypeError as error:
    print(error)
```

Output:
```text
2026-07-01 17:30:00+05:30
2026-07-01 08:00:00-04:00
can't compare offset-naive and offset-aware datetimes
```

**UTC** is the world time without summer changes. `zoneinfo` knows the rules of all regions. Use names such as `Europe/Paris` and not fixed offsets like +01:00, because the offset changes during the year. On Windows, the list of zones may come from the package `tzdata`.

### The rules that keep you safe

1. Take the current time with `datetime.now(timezone.utc)`. `datetime.now()` is naive, and `datetime.utcnow()` is naive too and is deprecated since Python 3.12.
2. Store and calculate in UTC.
3. Convert to the user's zone only when you show it.

There is one exception. For an event in the future, such as "every Monday at 9:00 in Paris", store the local time **and** the name of the zone. If the rules of the region change, the event stays at 9:00.

### Days that do not have 24 hours

When clocks change in spring, one local hour does not exist. In autumn, one hour happens twice.

```python
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

paris = ZoneInfo("Europe/Paris")
evening = datetime(2026, 3, 28, 20, 0, tzinfo=paris)
wall = evening + timedelta(days=1)
real = (evening.astimezone(timezone.utc) + timedelta(hours=24)).astimezone(paris)
print(wall)
print(real)
```

Output:
```text
2026-03-29 20:00:00+02:00
2026-03-29 21:00:00+02:00
```

Adding to an aware `datetime` moves the clock on the wall: the same time on the next day. Only 23 hours really passed. If you need 24 real hours, calculate in UTC. Neither is wrong. You have to know which one you want.

### Measuring how long something takes

Do not subtract two `datetime.now()` values. The system clock can be corrected in between, so the result can even be negative. Use `time.perf_counter()` for short measurements and `time.monotonic()` for timeouts. They only move forward.

### Exercise

A server stores `2026-11-05T22:15:00+00:00` as the time of an order. Print the local date and time for a customer in Tokyo in the form `06 Nov 2026, 07:15`. Then print whether the order is older than 30 days at `2026-12-10T00:00:00+00:00`.

### Solution

```python
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

ordered = datetime.fromisoformat("2026-11-05T22:15:00+00:00")
now = datetime.fromisoformat("2026-12-10T00:00:00+00:00")
local = ordered.astimezone(ZoneInfo("Asia/Tokyo"))
print(local.strftime("%d %b %Y, %H:%M"))
print(now - ordered > timedelta(days=30))
```

Output:
```text
06 Nov 2026, 07:15
True
```

The date in Tokyo is already the next day. If you had stored only the date in UTC, the customer would see the wrong one.

### Key points

- `strptime` parses text, `strftime` formats it, and ISO format is best between programs.
- A naive datetime has no zone. Aware ones mean one exact moment, and the two cannot be compared with `<`.
- Use `datetime.now(timezone.utc)`, store UTC, and convert only for display.
- Adding a day to a local time is not always 24 hours.
- Measure durations with `time.perf_counter()` or `time.monotonic()`.

### Questions

Question: What is the difference between a naive and an aware datetime?
Answer: An aware datetime carries a time zone and so means one exact moment. A naive one has only the numbers of a clock and no place. Comparing them with < raises a TypeError, which is good, because the answer would be a guess.

Question: How should a server store times?
Answer: In UTC, as aware values, and convert to the user's zone only for display. For future events at a local time, such as a weekly meeting, I store the local time with the name of the zone, because the offset or even the law can change.

Question: Why should you not measure a duration with datetime.now()?
Answer: It reads the system clock, which can be adjusted while the code runs, so the difference can be wrong or negative. time.perf_counter and time.monotonic only move forward and are made for this.

Question: Why does timedelta have no months?
Answer: A timedelta is a fixed length of time, and months have 28 to 31 days. What "one month later" means for the 31st is a business rule, so the code has to decide it, often by taking the last day of the shorter month.

## Regular expressions
You must find all order numbers in a long text, or check that a code has the right form. With `find` and `split` this becomes long and fragile. A **regular expression** is a small pattern language for text. In Python it lives in the module `re`.

```python
import re

text = "Orders A-1042 and B-77 shipped, order C-9 is late."
print(re.findall(r"[A-Z]-\d+", text))

match = re.search(r"([A-Z])-(\d+)", text)
print(match.group(), match.group(1), match.group(2), match.span())
print(re.sub(r"\d+", "#", text))
```

Output:
```text
['A-1042', 'B-77', 'C-9']
A-1042 A 1042 (7, 13)
Orders A-# and B-# shipped, order C-# is late.
```

Read `[A-Z]-\d+` from left to right: one capital letter, a hyphen, and one or more digits. Always write patterns as raw strings with `r`, so that Python leaves the backslashes alone.

### The pieces

| Pattern | Fits |
|---|---|
| `.` | any character except a new line |
| `\d`, `\w`, `\s` | a digit, a word character, a space or similar |
| `\D`, `\W`, `\S` | the opposite |
| `[abc]`, `[^abc]`, `[a-f]` | one of these, none of these, a range |
| `a*`, `a+`, `a?` | zero or more, one or more, zero or one |
| `a{3}`, `a{2,4}` | exactly 3, from 2 to 4 |
| `^`, `$` | the start, the end |
| `\b` | the edge of a word |
| `a\|b` | a or b |
| `(...)`, `(?P<name>...)`, `(?:...)` | a group, a named group, a group that is not kept |
| `\.` | a real dot |

### The functions

- `re.search` finds the first place anywhere in the text.
- `re.match` looks only at the start of the text.
- `re.fullmatch` needs the whole text to fit. Use it to check input.
- `re.findall` gives a list of texts. If the pattern has groups, it gives the groups instead.
- `re.finditer` gives match objects one after another.
- `re.sub` replaces, and `re.split` splits by a pattern.

The first three give a match object or `None`. Test for `None` before you call `group`, or you get the famous error "'NoneType' object has no attribute 'group'".

### Named groups

Names make a pattern easier to read and to change. The flag `re.VERBOSE` lets you put spaces and comments into it.

```python
import re

LINE = re.compile(
    r"""
    (?P<time>\d{2}:\d{2})   # hours and minutes
    \s+
    (?P<level>[A-Z]+)
    \s+
    (?P<message>.*)
    """,
    re.VERBOSE,
)

for line in ["09:15 ERROR disk is full", "no time here"]:
    match = LINE.fullmatch(line)
    print(match.groupdict() if match else "skipped")
```

Output:
```text
{'time': '09:15', 'level': 'ERROR', 'message': 'disk is full'}
skipped
```

`re.compile` stores the prepared pattern. It is useful in a loop and gives the pattern a name. Other flags are `re.IGNORECASE` and `re.MULTILINE`, which makes `^` and `$` work for each line.

### Greedy and lazy

`*` and `+` are **greedy**. They take as much as they can. Add `?` to make them take as little as they can.

```python
import re

html = "<b>one</b> and <b>two</b>"
print(re.findall(r"<b>.*</b>", html))
print(re.findall(r"<b>(.*?)</b>", html))
print(re.findall(r"<b>([^<]*)</b>", html))
```

Output:
```text
['<b>one</b> and <b>two</b>']
['one', 'two']
['one', 'two']
```

The first pattern ran to the last `</b>`. The third says exactly what may stand between the tags, "anything but `<`", and that is often the clearest and fastest way.

### When a pattern is the wrong tool

- For a fixed text, use `in`, `startswith`, `split` or `replace`. They are faster and easier to read.
- For HTML, JSON or CSV, use a real parser. These formats can be nested, and patterns break on the first unusual file.
- To check an e-mail address, test for something simple with an `@`, and send a message. The full rules are far too long for a pattern.

> A pattern such as `(a+)+$` can take longer and longer with each extra character, because it can split the text in very many ways. With text from users, this can stop a server. Avoid a repeat inside a repeat, and limit the length of the input.

When you put user text into a pattern, call `re.escape(text)` first, so that a dot means a dot.

### Exercise

Hide card numbers in a log. In the text `"card 4000-1234-5678-9010 paid, ref 4000"`, replace each number of the form four times four digits with hyphens by stars, but keep the last four digits. The result is `card ****-9010 paid, ref 4000`.

### Solution

```python
import re

text = "card 4000-1234-5678-9010 paid, ref 4000"
print(re.sub(r"\b(?:\d{4}-){3}(\d{4})\b", r"****-\1", text))
```

Output:
```text
card ****-9010 paid, ref 4000
```

`(?:\d{4}-){3}` fits three blocks without keeping them. The last block is group 1, and `\1` puts it into the result. The short number does not fit, so it stays.

### Key points

- Write patterns as raw strings, and check input with `fullmatch`, not with `match`.
- `search` and `match` give `None` when nothing fits, so test before you use the result.
- `*` and `+` take as much as possible. `*?` and `+?` take as little as possible.
- Use string methods for simple cases and a parser for HTML or JSON.
- A repeat inside a repeat can become extremely slow on hostile input.

### Questions

Question: What is the difference between re.match, re.search and re.fullmatch?
Answer: match tries only at the start of the text, search looks for the first fit anywhere, and fullmatch needs the whole text to fit. For checking input I use fullmatch, because match would accept "123abc" for the pattern of digits.

Question: What does greedy mean in a regular expression?
Answer: Repeats such as * and + take as many characters as they can and give some back only when the rest does not fit. So <b>.*</b> can span several tags. A question mark after the repeat makes it lazy, or I say exactly which characters are allowed.

Question: How can a regular expression become a security problem?
Answer: Some patterns with a repeat inside a repeat need a number of steps that grows exponentially when the text almost fits. A user can send such a text and keep the server busy. I avoid these patterns, limit the input length, and escape user text with re.escape before I put it into a pattern.

Question: Why write r"\d+" and not "\d+"?
Answer: In a normal string the backslash starts an escape, so "\b" would be a backspace character and "\d" gives a warning. A raw string passes the backslashes to re unchanged.

## Other programs, web services and databases
Real scripts are often glue: they start other programs, call a web service and store something in a database. The standard library can do all three. Each has one mistake that can cost you a lot, and this lesson shows how to avoid it.

### Running other programs

`subprocess.run` starts a program, waits for it and gives you the result.

```python
import subprocess
import sys

result = subprocess.run(
    [sys.executable, "-c", "print('hi from outside')"],
    capture_output=True,
    text=True,
    check=True,
    timeout=30,
)
print(result.returncode, result.stdout.strip())
try:
    subprocess.run([sys.executable, "-c", "raise SystemExit(3)"], check=True)
except subprocess.CalledProcessError as error:
    print("failed with code", error.returncode)
```

Output:
```text
0 hi from outside
failed with code 3
```

- The command is a **list**: the program first, then each argument on its own.
- `capture_output=True` collects what the program prints, and `text=True` gives strings instead of bytes.
- `check=True` raises an error when the program fails. Without it, a failure is silent, because `run` only stores the exit code. By custom, 0 means success.
- `timeout` stops a program that hangs.

`sys.executable` is the path of the Python that runs now.

> Do not build a command as one string with `shell=True` from user input. With the file name `x; rm -rf ~`, the shell would run a second command. In a list, the name stays one harmless argument.

### Calling a web service

The standard library has `urllib.request`. Most projects install a friendlier package such as `requests` or `httpx`. The points to watch are the same.

```python
import json
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


def load_user(user_id):
    request = Request(
        f"https://api.example.com/users/{user_id}",
        headers={"Accept": "application/json"},
    )
    try:
        with urlopen(request, timeout=10) as response:
            return json.load(response)
    except HTTPError as error:
        if error.code == 404:
            return None
        raise
    except URLError as error:
        raise ConnectionError(f"no answer: {error.reason}") from error
```

- Always set a **timeout**. Without one, a server that never answers can block your program for a very long time.
- Decide what each status means. 404 may be a normal "no such user". A status of 500 or more is a fault of the server and can be tried again after a pause. Most others in the 400s are your mistake, and repeating will not help.
- Repeat only requests that are safe to do twice. Reading is safe. Creating a payment is not, unless the service offers a key against duplicates.
- Never write passwords or tokens into the code. Read them from the environment with `os.environ["API_TOKEN"]`.

### A small database

SQLite keeps a whole database in one file, and Python includes it. `":memory:"` gives a temporary one, good for tests.

```python
import sqlite3

db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT UNIQUE)")
with db:
    db.executemany("INSERT INTO users (name) VALUES (?)", [("Mina",), ("O'Hara",)])

name = "O'Hara"
print(db.execute("SELECT id FROM users WHERE name = ?", (name,)).fetchone())
try:
    with db:
        db.execute("INSERT INTO users (name) VALUES (?)", ("Lena",))
        db.execute("INSERT INTO users (name) VALUES (?)", ("Mina",))
except sqlite3.IntegrityError as error:
    print("rolled back:", error)
print(db.execute("SELECT count(*) FROM users").fetchone()[0])
db.close()
```

Output:
```text
(2,)
rolled back: UNIQUE constraint failed: users.name
2
```

The `?` is a **placeholder**. The value travels apart from the command, so the quote in `O'Hara` is no problem. If you write `f"... WHERE name = '{name}'"`, the text of a user becomes part of the command. A name like `' OR '1'='1` would then return all users. This attack is called **SQL injection**, and placeholders are the cure in every database library. `(name,)` needs its comma, because it must be a tuple.

`with db:` is a transaction. It saves at the end, or undoes everything if an error happens. "Lena" was not stored, although her line worked, since the next one failed.

### Three more safety rules

- `eval` and `exec` run any code in a text. Never use them on input. For a Python literal such as `"[1, 2]"`, use `ast.literal_eval`.
- `random` is predictable. For tokens and reset links, use `secrets.token_urlsafe(32)`.
- Do not store passwords with a plain fast hash such as SHA-256. Use `hashlib.scrypt` or a password library, with a random salt for each user. Compare secrets with `hmac.compare_digest`.

### Exercise

Write `add_user(db, name)` for the table above. It returns the new id, or `None` if the name exists already. Do not first ask with a SELECT whether the name exists, and say why.

### Solution

```python
import sqlite3


def add_user(db, name):
    try:
        with db:
            cursor = db.execute("INSERT INTO users (name) VALUES (?)", (name,))
        return cursor.lastrowid
    except sqlite3.IntegrityError:
        return None


db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT UNIQUE)")
print(add_user(db, "Mina"), add_user(db, "Omar"), add_user(db, "Mina"))
```

Output:
```text
1 2 None
```

Between a SELECT and an INSERT, another program could add the same name. The `UNIQUE` rule in the database is checked at the moment of writing, so it is always right.

### Key points

- Pass commands to `subprocess.run` as a list, with `check=True` and a timeout.
- Every network call needs a timeout and a plan for each kind of failure.
- Use placeholders for all values in SQL, never f-strings.
- `with db:` saves everything or nothing.
- Use `secrets` for tokens, a slow password hash for passwords, and never `eval` on input.

### Questions

Question: How do you prevent SQL injection in Python?
Answer: I never build SQL from user text with f-strings or +. I write placeholders and pass the values as a separate argument, so the database treats them as data. Table or column names cannot be placeholders, so I choose them from a fixed list.

Question: What is dangerous about subprocess with shell=True?
Answer: The string is given to a shell, which gives a meaning to characters such as ; and |. If part of it comes from a user, they can run their own commands. With a list and no shell, each argument is passed as it is.

Question: A script that calls a web service hangs for hours at night. What is the first thing you check?
Answer: Whether the calls have a timeout. Without one, a connection that never answers can block for a very long time. I set a timeout, catch the error, and try again a few times with growing pauses if the request is safe to repeat.

Question: Why use the secrets module and not random for a password reset link?
Answer: random is made for simulations. Its values follow from an internal state that can be worked out from enough output, so an attacker could predict the next ones. secrets takes its values from the secure source of the operating system.
