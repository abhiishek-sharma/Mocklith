---
title: Project: a log report tool
level: intermediate
---

## Project: plan the tool and parse its input
Reading about Python is not enough. In this chapter you build a small, complete tool, called `trafficlog`. A web shop writes one line for each request. The owner asks: which pages are used most, which are slow, and how many requests fail?

```text
2026-05-04T10:15:02 GET /cart 200 84
2026-05-04T10:15:03 GET /search 200 412
2026-05-04T10:15:03 POST /pay 500 1290
broken line
```

The fields are the time, the method, the path, the status and the duration in milliseconds. A status of 500 or more means that the server failed.

### Plan before you type

Write down what goes in, what comes out, and what can go wrong.

- In: a file or the standard input, possibly many gigabytes.
- Out: a table for people, or JSON for other programs.
- Problems: broken lines, an empty file, a file that does not exist.

Then cut the work into parts that know little about each other.

| Part | Job | Knows about files or the screen? |
|---|---|---|
| `parsing.py` | text line to record | no |
| `report.py` | records to numbers | no |
| `cli.py` | options, reading, printing, exit code | yes |

Only the last part touches the outside world. The first two take values and return values, so they can be tested with a few lines of text. This split is the most useful habit in the whole chapter.

### The record

One line becomes one object with real types: a `datetime`, an `int`, and so on. After this step, nobody has to think about text any more.

```python
from dataclasses import dataclass
from datetime import datetime


class LineError(ValueError):
    """A log line that does not have the expected form."""


@dataclass(frozen=True, slots=True)
class Hit:
    time: datetime
    method: str
    path: str
    status: int
    ms: int


def parse_line(line: str) -> Hit:
    fields = line.split()
    if len(fields) != 5:
        raise LineError(f"expected 5 fields, got {len(fields)}")
    time, method, path, status, ms = fields
    try:
        return Hit(datetime.fromisoformat(time), method, path, int(status), int(ms))
    except ValueError as error:
        raise LineError(str(error)) from error


print(parse_line("2026-05-04T10:15:02 GET /cart 200 84"))
for bad in ["broken line", "2026-05-04T10:15:02 GET /cart ok 84"]:
    try:
        parse_line(bad)
    except LineError as error:
        print("LineError:", error)
```

Output:
```text
Hit(time=datetime.datetime(2026, 5, 4, 10, 15, 2), method='GET', path='/cart', status=200, ms=84)
LineError: expected 5 fields, got 2
LineError: invalid literal for int() with base 10: 'ok'
```

Why these choices? The record is frozen, because a request in the past does not change. `slots=True` saves memory when there are many of them. All problems become one `LineError`, so the caller needs one `except`. The technical cause is still attached for whoever debugs it.

### What to do with bad lines

One broken line must not stop a report about a million good ones. Dropping it in silence is also wrong: if half of the file is broken, the numbers mean nothing, and the owner should know. So count the bad lines and remember where they are.

```python
def read_hits(lines, problems):
    """Yield a Hit for each good line and note the bad ones."""
    for number, line in enumerate(lines, start=1):
        if not line.strip():
            continue
        try:
            yield parse_line(line)
        except LineError as error:
            problems.append((number, str(error)))
```

`read_hits` is a generator, so a file of any size flows through it line by line. `lines` can be an open file, `sys.stdin` or a list in a test. The function does not know the difference. `problems` is a list from the caller. When the caller has used all hits, the list is complete, and not before.

If a file is totally wrong, say a photo, `problems` could grow very large. A real tool would keep the first ten and only count the rest.

### Exercise

The owner has a second kind of log, where the duration has a unit, as in `84ms` or `1.29s`. Write `parse_ms(text)` that accepts `"84"`, `"84ms"` and `"1.29s"` and returns whole milliseconds. Anything else raises a `ValueError`.

### Solution

```python
import re

DURATION = re.compile(r"(\d+(?:\.\d+)?)(ms|s)?")


def parse_ms(text: str) -> int:
    match = DURATION.fullmatch(text)
    if match is None:
        raise ValueError(f"not a duration: {text!r}")
    number, unit = match.groups()
    return round(float(number) * (1000 if unit == "s" else 1))


print(parse_ms("84"), parse_ms("84ms"), parse_ms("1.29s"))
try:
    parse_ms("fast")
except ValueError as error:
    print(error)
```

Output:
```text
84 84 1290
not a duration: 'fast'
```

`parse_line` would call `parse_ms(ms)` instead of `int(ms)`. No other part of the tool has to change, because a `Hit` still holds whole milliseconds.

### Key points

- Decide on input, output and failures before you write code.
- Keep the outside world, such as files and the screen, in one thin part.
- Turn text into typed records at the border, and work only with records inside.
- Count and report bad input. Neither stop at it nor hide it.
- A generator lets the same code handle ten lines or ten million.

### Questions

Question: Why do you separate parsing, calculating and printing in a small tool?
Answer: Each part can be tested with plain values, without files or captured output. I can also change one, for example print JSON instead of a table, without touching the others. The mix of all three in one function is what makes scripts hard to change.

Question: How should a program that processes a million lines treat a broken one?
Answer: It should go on, but keep a count and the line number of the bad ones and report them at the end. Stopping at the first makes the tool useless on real data, and skipping silently hides that the result is incomplete.

Question: Why turn each line into a dataclass and not keep it as a dict or a tuple?
Answer: The fields have names and types, so mistakes such as a wrong name fail at once and tools can check them. Conversion happens in one place. A tuple needs positions that nobody remembers, and a dict accepts any key.

## Project: calculate the report
Now you have a stream of `Hit` records. The owner wants to know, for each path, how many requests there were, how many failed and how slow they were.

### Which number describes slowness?

The average is a bad answer. Suppose that 95 requests take 50 ms and 5 take 4000 ms. The average is 247 ms, and no user ever saw this number. Most were happy, and five waited four seconds. A **percentile** is more honest. The 95th percentile, called p95, is a duration that 95 percent of the requests did not exceed. The 50th percentile is the **median**, the value in the middle.

There are several exact definitions. A simple one is the **nearest rank**: sort the values, and take the one at the position "p percent of the count", rounded up.

```python
def percentile(values, percent):
    """Return the nearest-rank percentile of a non-empty list."""
    ordered = sorted(values)
    rank = -(-len(ordered) * percent // 100)
    return ordered[max(rank, 1) - 1]


times = [50] * 95 + [4000] * 5
print(sum(times) // len(times))
print(percentile(times, 50), percentile(times, 95), percentile(times, 99))
print(percentile([7], 95))
```

Output:
```text
247
50 50 4000
7
```

`-(-a // b)` rounds up, as you saw in the lesson on numbers. The rank counts from 1, and list positions count from 0, so we subtract one.

### One pass over the data

The hits come from a generator and can be used only once. So one loop must collect everything.

```python
from collections import defaultdict
from dataclasses import dataclass, field


@dataclass
class PathStats:
    times: list[int] = field(default_factory=list)
    errors: int = 0

    def add(self, status, ms):
        self.times.append(ms)
        self.errors += status >= 500


def percentile(values, percent):
    ordered = sorted(values)
    rank = -(-len(ordered) * percent // 100)
    return ordered[max(rank, 1) - 1]


def summarize(hits, top=10):
    stats = defaultdict(PathStats)
    for path, status, ms in hits:
        stats[path].add(status, ms)
    rows = [
        {
            "path": path,
            "requests": len(item.times),
            "errors": item.errors,
            "p95_ms": percentile(item.times, 95),
        }
        for path, item in stats.items()
    ]
    rows.sort(key=lambda row: (-row["requests"], row["path"]))
    return rows[:top]
```

- `defaultdict(PathStats)` creates an empty `PathStats` for each new path.
- `self.errors += status >= 500` adds `True` or `False`, which count as 1 and 0.
- The sort key puts the most used path first and orders equal ones by name. Without the second part, the order of ties would depend on the input, and a test could be hard to write.

To keep the example short, each hit is a tuple here. In the project, write `for hit in hits: stats[hit.path].add(hit.status, hit.ms)`.

### How much memory does it use?

The lines are not kept, but one number for each request is. A list needs about 8 bytes for each reference, and an int object about 28 more, though Python shares one object for each small number. For ten million requests that can be a few hundred megabytes. Is that a problem? Decide with numbers, not by feeling. For a daily report it is fine.

If it is not, durations can be counted in **buckets**: how many took up to 10 ms, up to 20 ms, and so on. A `Counter` with `ms // 10 * 10` as the key needs only one entry for each bucket, and the percentile is exact to 10 ms. Monitoring systems do the same.

### Showing the result

The table needs columns that line up. Take the width from the longest path.

```python
def format_table(rows):
    if not rows:
        return "no requests"
    width = max(len("path"), *(len(row["path"]) for row in rows))
    lines = [f"{'path':<{width}} {'requests':>8} {'errors':>6} {'p95 ms':>7}"]
    for row in rows:
        lines.append(
            f"{row['path']:<{width}} {row['requests']:>8}"
            f" {row['errors']:>6} {row['p95_ms']:>7}"
        )
    return "\n".join(lines)


print(format_table([
    {"path": "/search", "requests": 812, "errors": 0, "p95_ms": 412},
    {"path": "/pay", "requests": 97, "errors": 3, "p95_ms": 1290},
]))
print(format_table([]))
```

Output:
```text
path    requests errors  p95 ms
/search      812      0     412
/pay          97      3    1290
no requests
```

The width inside the braces, `{width}`, is itself a value. The function returns text and does not print it, so a test can compare it, and another part can write it to a file. The empty case is handled first, since `max` would otherwise have nothing useful to work with.

### Exercise

The owner asks for the busiest minute. Write `busiest_minute(times)`. It takes ISO time texts such as `"2026-05-04T10:15:02"` and returns the minute and the number of requests, or `None` when there are none. For ties, return the earliest minute.

### Solution

```python
from collections import Counter


def busiest_minute(times):
    counts = Counter(time[:16] for time in times)
    if not counts:
        return None
    return min(counts.items(), key=lambda item: (-item[1], item[0]))


print(busiest_minute([
    "2026-05-04T10:16:09",
    "2026-05-04T10:15:02",
    "2026-05-04T10:15:03",
    "2026-05-04T10:16:44",
]))
print(busiest_minute([]))
```

Output:
```text
('2026-05-04T10:15', 2)
None
```

`most_common(1)` would return the minute that was seen first in the input, not the earliest. ISO text sorts in the order of time, so it can be compared as text.

### Key points

- An average hides slow requests. Use the median and p95 or p99.
- A generator allows one pass, so collect everything in one loop.
- Give ties a fixed order, so that the result is the same every time.
- Return text from a formatting function, and print it somewhere else.
- Estimate memory with numbers before you make the code more complex.

### Questions

Question: Why do teams look at p95 and not at the average response time?
Answer: A few very slow requests pull the average up, or many fast ones hide them, and the average may be a value nobody experienced. p95 says that 95 percent of the requests were at least this fast, so it shows what the slower users see.

Question: How would you compute percentiles over billions of durations?
Answer: Not with a full list. I count the durations in buckets and find the bucket in which the wanted rank falls, so memory depends on the number of buckets. The answer is exact only to the bucket size. There are also special data structures for approximate percentiles.

Question: Your report shows equal rows in a different order from run to run. How do you repair it?
Answer: The sort key does not decide between ties, or the data comes from a set. I add a second part to the key, for example the path, so the order is always complete.

## Project: command line, exit codes and tests
The parts work. Now they need a front door: a command that people and other programs can use.

### Reading options with argparse

`argparse` reads the words after the command, checks them, and writes the help page for you.

```python
import argparse


def build_parser():
    parser = argparse.ArgumentParser(
        prog="trafficlog", description="Report on web server logs."
    )
    parser.add_argument("file", nargs="?", default="-", help="log, - for stdin")
    parser.add_argument("--top", type=int, default=10, help="number of paths")
    parser.add_argument("--json", action="store_true", help="print JSON")
    parser.add_argument("--max-errors", type=float, metavar="PERCENT")
    return parser


options = build_parser().parse_args(["shop.log", "--top", "3", "--json"])
print(options.file, options.top, options.json, options.max_errors)
options = build_parser().parse_args([])
print(options.file, options.top, options.json)
```

Output:
```text
shop.log 3 True None
- 10 False
```

- A name without hyphens is a **positional** argument. `nargs="?"` makes it optional.
- `type=int` converts the text. For `--top many`, argparse prints an error and ends the program with code 2.
- `action="store_true"` makes a switch without a value.
- `--max-errors` becomes `options.max_errors`, with an underscore.

A hyphen as the file name means standard input, a custom of command-line tools. It allows `grep /pay shop.log | trafficlog`.

### The main function

Put these imports at the top of `cli.py`, together with `build_parser`, and then the function.

```python
import json
import sys

from trafficlog.parsing import read_hits
from trafficlog.report import format_table, summarize


def main(argv=None):
    options = build_parser().parse_args(argv)
    problems = []
    try:
        if options.file == "-":
            rows = summarize(read_hits(sys.stdin, problems), options.top)
        else:
            with open(options.file, encoding="utf-8", errors="replace") as lines:
                rows = summarize(read_hits(lines, problems), options.top)
    except OSError as error:
        print(f"trafficlog: {error}", file=sys.stderr)
        return 2
    print(json.dumps(rows) if options.json else format_table(rows))
    for number, message in problems[:10]:
        print(f"line {number}: {message}", file=sys.stderr)
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
```

Several details here separate a tool from a script.

- `main` takes the arguments as a parameter. With `None`, argparse uses the real command line. A test can pass a list.
- The result goes to the **standard output**, and problems go to the **standard error**. So `trafficlog --json shop.log > out.json` gives a clean file, and the user still sees the warnings.
- The **exit code** tells other programs what happened. 0 means success. Here 1 means that some lines were broken, and 2 means that the file could not be read.
- A missing file gives one clear line. A traceback is for programmers, not for the owner of a shop. Unexpected errors still show one, and that is right.
- `errors="replace"` keeps a single damaged byte from ending the run.

`sys.exit(main())` turns the returned number into the exit code. The entry `trafficlog = "trafficlog.cli:main"` in `pyproject.toml` does the same for the installed command.

### Tests for the tool

```python
import json

from trafficlog.cli import main

LOG = """\
2026-05-04T10:15:02 GET /cart 200 84
2026-05-04T10:15:03 POST /pay 500 1290
2026-05-04T10:15:04 GET /cart 200 90
"""


def test_reports_paths_as_json(tmp_path, capsys):
    file = tmp_path / "shop.log"
    file.write_text(LOG, encoding="utf-8")
    assert main([str(file), "--json", "--top", "1"]) == 0
    rows = json.loads(capsys.readouterr().out)
    assert rows == [{"path": "/cart", "requests": 2, "errors": 0, "p95_ms": 90}]


def test_broken_line_is_reported(tmp_path, capsys):
    file = tmp_path / "shop.log"
    file.write_text(LOG + "broken line\n", encoding="utf-8")
    assert main([str(file)]) == 1
    captured = capsys.readouterr()
    assert "/pay" in captured.out
    assert "line 4: expected 5 fields, got 2" in captured.err


def test_missing_file(tmp_path, capsys):
    assert main([str(tmp_path / "none.log")]) == 2
    assert "none.log" in capsys.readouterr().err
```

These tests go through the whole program, but without starting a new process, so they are fast. The small functions have their own tests with more cases: edges of `percentile`, all kinds of broken lines, ties in the order.

### Finishing it

Write a short README: what the tool does, how to install it, and one example with its output. Install it in a new environment and run it on a real file before you tell anyone that it is finished. Something is always missing the first time, often a dependency or a file.

Ideas for going on: read several files, support compressed logs with `gzip.open(path, "rt")`, compare two days, or show the busiest minute.

### Exercise

Add the behavior of `--max-errors PERCENT`. If the share of failed requests over all rows is larger than the given number, the exit code is 3, so that a scheduled job can send an alarm. Write a function `exit_code(rows, problems, max_errors)` that decides, with 3 winning over 1.

### Solution

```python
def exit_code(rows, problems, max_errors):
    requests = sum(row["requests"] for row in rows)
    errors = sum(row["errors"] for row in rows)
    if max_errors is not None and requests:
        if errors * 100 / requests > max_errors:
            return 3
    return 1 if problems else 0


rows = [{"requests": 90, "errors": 0}, {"requests": 10, "errors": 5}]
print(exit_code(rows, [], None), exit_code(rows, [(4, "bad")], None))
print(exit_code(rows, [(4, "bad")], 2.5), exit_code(rows, [], 5))
print(exit_code([], [], 0))
```

Output:
```text
0 1
3 0
0
```

There is a trap. `summarize` cuts the rows to `--top`, so the share would be wrong for a file with more paths. Calculate the exit code from all rows and cut them only for the display. `is not None` matters as well, because `--max-errors 0` is a sensible value.

### Key points

- `argparse` checks options, converts types and writes the help page.
- Results go to standard output, problems to standard error, and the exit code sums it up.
- Let `main(argv=None)` return a number, so that tests can call it.
- Show users a clear message for expected problems, and keep tracebacks for bugs.
- Try the installed tool in a clean environment before you share it.

### Questions

Question: Why should a command-line tool write errors to standard error?
Answer: The standard output is often sent to a file or to another program. If messages were mixed in, they would damage the data. With standard error, the output stays clean, and the user still sees the message on the screen.

Question: What is an exit code, and who reads it?
Answer: It is a small number that a program gives back to the system when it ends. Zero means success, and other values mean some kind of failure. Shell scripts, schedulers and build servers use it to decide whether to go on.

Question: How do you make a command-line program easy to test?
Answer: I keep the logic in functions without input and output, and I write main so that it takes the list of arguments and returns the exit code. Tests call main directly with a temporary file and read the captured output.

Question: When should a tool show a traceback, and when not?
Answer: For problems that I expect, such as a missing file or a wrong option, the user needs one clear sentence. For an unexpected error, which is a bug, the traceback should be kept, on the screen or in a log, because it is needed for the repair.
