---
title: Narrowing the search
level: intermediate
---

## Halving the search space
The path from the input to the wrong output has twenty steps in five services. Reading all of it takes days. There is a better way, and it is the most powerful idea in debugging: with each look, throw away half of what is left. Twenty steps then need about five looks, and a thousand need ten.

### Look in the middle

Choose a point near the middle of the path where you can see the data. If it is still right there, the fault comes later. If it is already wrong, the fault comes earlier. Repeat this in the half that remains.

```python
def clean(rows):
    return [row.strip() for row in rows]


def to_numbers(rows):
    return [float(row.replace(",", "")) for row in rows]


def convert(amounts):
    return [round(amount * 1.1, 2) for amount in amounts]


def total(amounts):
    return round(sum(amounts), 2)


value = [" 10.00", "2,50 ", "4.00"]
for step in (clean, to_numbers, convert, total):
    value = step(value)
    print(f"{step.__name__:<11}{value}")
```

Output:
```text
clean      ['10.00', '2,50', '4.00']
to_numbers [10.0, 250.0, 4.0]
convert    [11.0, 275.0, 4.4]
total      290.4
```

The expected total is about 18. After `clean` everything is right, after `to_numbers` it is wrong. So the fault is in one function of four, and you need not think about the others at all. The decimal comma in `2,50` was removed as if it separated thousands.

### Where are good points?

Good points are the borders between parts, because data must have a readable form there: the request in the network tab, a message in a queue, a row in the database, a file between two programs. One look at the database tells you whether to search in the part that writes or in the part that reads. Begin with these borders before you go into the code.

### Halving other things

| What is long | How to halve it |
|---|---|
| input file | first half, second half |
| list of commits | `git bisect`, in the next lesson |
| configuration | half of the settings to their defaults |
| plugins, extensions | turn half of them off |
| a big function | return early in the middle with fixed data |
| style sheets | remove half of the rules |
| differences between two systems | make half of them equal |

The last line is the way to solve "works here, not there". List the differences: version, configuration, data, user, network. Take over half of them from the working system and look which side you are on now.

### Conditions

Halving needs a clear answer at each step: good or bad. Two situations disturb it.

- **The failure is not certain.** With a failure in one of ten runs, "good" after a single run means nothing. Repeat each step often enough, or make the failure more frequent first.
- **Two causes together.** If neither half fails alone, the failure needs parts of both. Then keep one half complete and halve the other.

### Compare with a working case

Halving needs one failing case. If you also have a **similar one that works**, compare them. Run both with the same log lines and look for the first difference:

```python
good = ["login ok", "cart 2 items", "tax DE 19%", "total 47.60"]
bad = ["login ok", "cart 2 items", "tax ?? 0%", "total 40.00"]
for number, (left, right) in enumerate(zip(good, bad), start=1):
    if left != right:
        print(f"first difference in line {number}: {left!r} / {right!r}")
        break
```

Output:
```text
first difference in line 3: 'tax DE 19%' / 'tax ?? 0%'
```

Only the **first** difference matters. All later ones may be its consequences. For real logs, remove the times and IDs before, since these always differ, and use `diff`.

### Do not halve blindly

If you have good evidence, such as a trace that names the line, use it. Halving is the method for when you have no idea, or when your ideas have failed twice. It is slow in no case and certain in most.

### Exercise

Reports are sent by mail each night: (1) a job reads orders from the database, (2) writes a CSV file, (3) uploads it to storage, (4) puts a message into a queue, (5) a second service reads it, (6) creates a PDF, (7) sends the mail. Today customers received an empty PDF. Where do you look first, and how do you go on?

### Solution

Look at the file in storage, after step 3. It is in the middle and easy to open. If it has the orders, steps 1 to 3 are fine, and you look at the message: does it name the right file? If the file is empty, look at the CSV and at the number of rows that the job has logged. Then only step 1 is left, for example a query with the wrong day after a change of the time zone. Two or three looks are enough. Beginning with the PDF code because "the PDF is empty" would be a guess.

### Key points

- Look at the data in the middle of the path, and then only at the half that contains the fault.
- Borders between parts, such as requests, queues, files and tables, are the best points to look.
- Settings, input, commits and plugins can be halved too.
- Compare a good and a bad run, and care only about the first difference.

### Questions

Question: How would you find which part of a ten step data pipeline produces a wrong value?
Answer: I check the data after a step near the middle. If it is wrong there, I search the earlier steps, otherwise the later ones, and repeat. Three or four looks are enough, because each one halves the steps that could hold the bug.

Question: A program works on your machine and fails on the server. How do you proceed?
Answer: I list the differences: versions, configuration, data, user rights, network, time zone. Then I make them equal step by step, half of them at a time, and see when the behavior changes. An identical container image removes most of them at once.

Question: Why does halving not work directly for a failure that appears only sometimes?
Answer: Each step needs a clear answer. One good run may be luck, so I could throw away the wrong half. I first make the failure more frequent, or I repeat each step so often that luck becomes unlikely.

Question: Two log files of a good and a bad run differ in 300 lines. Where do you look?
Answer: I remove times and IDs, which always differ, and look at the first remaining difference. Up to there both runs behaved in the same way. Everything after it may only be a consequence.

## Finding the change that broke it with git bisect
"It worked three weeks ago." Since then there were 200 commits by nine people. Reading them all is hopeless. But the history is a list with a good end and a bad end, so you can halve it. Git does the bookkeeping for you.

### By hand

```bash
git bisect start
git bisect bad
git bisect good v2.3.0
```

The first command begins, the second says that the present commit is bad, and the third names a commit that was good. Git now checks out a commit in the middle. You build and try it, and tell Git the result with `git bisect good` or `git bisect bad`. It moves to the next one:

```text
Bisecting: 5 revisions left to test after this (roughly 3 steps)
[5bdc837235a691fe06a0289086da1883260ab9d8] Change 6
```

For 200 commits you need about eight tries. At the end, Git names the first bad commit. `git bisect reset` brings you back to where you were. If you forget it, you go on working at an old commit and wonder where your files are.

If a commit cannot be tested, for example because it does not build, say `git bisect skip`.

### Automatically

If a command can decide, Git does everything alone:

```bash
git bisect start HEAD v2.3.0
git bisect run python check_total.py
git bisect reset
```

```python
# check_total.py
import sys

from price import total

sys.exit(0 if total([2, 2, 3]) == 7 else 1)
```

Git runs the command at each step and reads its **exit code**: 0 means good, 125 means "cannot be tested, skip", and the others from 1 to 127 mean bad. The end looks like this:

```text
1c0f00bf3774394a076a3905b85cc8553abb0177 is the first bad commit
commit 1c0f00bf3774394a076a3905b85cc8553abb0177

    Speed up total

 price.py  | 2 +-
```

`git show 1c0f00b` then shows a single small change:

```text
-    return sum(prices)
+    return sum(set(prices))
```

The set removes equal prices. In the whole project, this fault would have been hard to find. In a change of one line you see it immediately. This is the best argument for **small commits**. If the first bad commit changes 60 files, bisect has helped you much less.

### Things to watch

- **The check must be outside of the history.** If the script `check_total.py` is a new file in the repository, it does not exist in old commits. Keep it as an untracked file or in another folder. The same goes for a new test.
- **Build cleanly at each step.** Old build results, installed packages or a database that has already been changed by a newer migration lead to wrong answers. Put the necessary steps into the script, and return 125 if the build fails.
- **One question only.** The check should test exactly this failure. If an old commit fails for another reason, it must not count as bad.
- **For a failure that comes only sometimes**, let the script try many times, and report bad if it fails once.

### When the code has not changed

Bisect finds changes in the repository. If the good commit of three weeks ago is **also** bad today, that is a very useful result: the cause is not in your code. Look for what else has changed: a library without a fixed version, a certificate that has expired, data, the browser, a service of others, the date itself.

### Other questions to the history

```bash
git log -p -- src/price.py
git log -S "set(prices)" --oneline
git blame -L 1,20 src/price.py
```

The first shows all changes of a file. The second finds the commits that added or removed this text. `git blame` shows for each line the commit that changed it last, and through this the reason in its message. It is meant for finding the reason, not for finding a guilty person.

### Exercise

The start page needs 4 seconds since some release. It was 1 second in version 5.0. There are 500 commits between them. How do you find the commit?

### Solution

Write a script that builds the application, starts it, measures the time of the start page five times and takes the median. It ends with 1 if the median is over 2.5 seconds, with 0 if it is below, and with 125 if the build fails. The limit lies in the middle between the good and the bad value, so small variations do no harm. Then run `git bisect start HEAD v5.0` and `git bisect run ./measure.sh`. About nine steps are needed. If the time grew in many small steps, bisect finds only the commit that crossed the limit. So measure a few versions in between first, to see whether there is one jump.

### Key points

- `git bisect` halves the history between a good and a bad commit, so 200 commits need about eight steps.
- `git bisect run` uses the exit code of a command: 0 good, 125 skip, other codes bad.
- Keep the check outside the history and build cleanly at each step.
- If the old good version is bad today, the cause lies outside of the code.

### Questions

Question: How does git bisect work, and when do you use it?
Answer: I name a good and a bad commit, and Git checks out the one in the middle. After each test I say good or bad, and it halves the rest until the first bad commit is found. I use it when something worked before and I do not know which of many changes broke it.

Question: What must a script for git bisect run return?
Answer: Exit code 0 if the commit is good, a code from 1 to 127 except 125 if it is bad, and 125 if the commit cannot be tested, for example because it does not build. The script must exist independently of the commits that are checked out.

Question: The version that worked last month shows the fault today as well. What do you conclude?
Answer: The cause is not a change in our code. Something around it has changed: a library, data, a certificate, a service that we call, the browser or the date. I compare the environment then and now and look for things without a fixed version.

Question: Why do small commits help in debugging?
Answer: The result of a bisect is one commit. If it is small, the fault can be seen in a few lines, and it can be undone without losing other work. A commit with sixty files leaves most of the search to me.

## Hypotheses and the usual suspects
A good debugger is not somebody who knows all bugs. But many bugs are old acquaintances. If you know the families and their typical signs, your first hypothesis is right more often. This lesson collects them, and it shows how to test a hypothesis so that you do not deceive yourself.

### A good hypothesis can fail

"Something is wrong with the cache" cannot be tested. "The page shows the old price for up to five minutes after a change, because the cache keeps it that long" can. It predicts something: after six minutes the price is right, and with an empty cache it is right at once.

Choose experiments that could prove you **wrong**. People like to look only for confirmation. If you believe in the cache, do not only look for cases with an old price. Turn the cache off. If the price is still old, you are free of a wrong idea in one minute.

Try the cheap experiments first, and also those that remove many possibilities at once.

### The usual suspects

| Family | Typical sign |
|---|---|
| Off by one | the first or last element is missing, or it fails only with an empty list |
| Missing value | works for most, fails for old or incomplete records |
| Wrong type | `"10" < "9"`, `1 + "1"`, a number that looks like text |
| Shared mutable data | a value changes although nobody seems to touch it |
| Copy or reference | a change in one place appears in another |
| Rounding | results differ by one cent, comparisons with `==` fail |
| Time zone and calendar | wrong by some hours, or fails at night or at the end of a month |
| Encoding | strange characters such as `Ã¼` |
| Cache | old data, right after a restart or in a private window |
| Order and timing | sometimes yes, sometimes no |
| Environment | works here, not there |
| Resources | works at first and fails after hours or under load |

### A few of them in action

```python
def add_tag(tag, tags=[]):
    tags.append(tag)
    return tags


print(add_tag("a"), add_tag("b"))

print(sorted(["10", "9", "100"]))
print(round(2.675, 2), 0.1 + 0.2 == 0.3)
print("München".encode("utf-8").decode("latin-1"))
print([n for n in range(1, 5)])
```

Output:
```text
['a', 'b'] ['a', 'b']
['10', '100', '9']
2.67 False
MÃ¼nchen
[1, 2, 3, 4]
```

One after the other: the default list is created once and shared by all calls. Texts are sorted letter by letter. 2.675 is stored as a slightly smaller number. The text was written in UTF-8 and read as Latin-1. `range` does not include its end. Each line looks harmless in a review.

Time deserves its own example, because it catches everyone:

```python
from datetime import datetime, timedelta, timezone

created = datetime(2031, 5, 1, 23, 30, tzinfo=timezone.utc)
delhi = timezone(timedelta(hours=5, minutes=30))
print(created.date(), created.astimezone(delhi).date())
```

Output:
```text
2031-05-01 2031-05-02
```

The same moment belongs to two different days. If the server groups by one and the page by the other, orders of the late evening are missing in the daily report.

### What has changed?

For something that worked before, this is the best question. Look for releases, settings, new data, more users, expired certificates, a new month or year. That something happened shortly before the failure is a good hint, but no proof. Test it by undoing the change.

### More than one cause

Sometimes a failure needs two conditions: an old record **and** the new version. If your fix helps in most cases but not in all, there may be a second defect. Do not bend the first explanation until it fits.

### Exercise

Orders in the daily report are missing, but only orders from the evening, and only since the server was moved to another country. Write two hypotheses with an experiment for each.

### Solution

1. "The new server uses another time zone, so the border of the day has moved." Experiment: print the time zone of the server and compare the time of a missing order in UTC and in local time. Prediction: the missing orders appear in the report of the next day.
2. "The job starts at another hour now and runs before the last orders arrive." Experiment: look at the start time in the log and start it again by hand. Prediction: the second run contains them.

The predictions differ, so one look at the report of the next day separates them. In both cases the lasting repair is to store and compare times in UTC and to name the time zone of the report explicitly.

### Key points

- State a hypothesis that predicts something and could turn out wrong.
- Prefer cheap experiments that exclude a lot.
- Know the families: off by one, missing values, types, shared data, time zones, encoding, caches, timing.
- Ask what has changed, but prove it by undoing the change.

### Questions

Question: What makes a good hypothesis in debugging?
Answer: It is specific, explains all facts that I have seen and predicts something that I can check quickly. Above all it can be wrong. "The cache returns the old price for five minutes" can be tested, "something is wrong with the cache" cannot.

Question: A daily report is wrong only for orders placed late in the evening. What do you suspect?
Answer: A time zone problem. The same moment belongs to different days in UTC and in local time, so the grouping by day differs between two parts of the system. I compare the stored time of one missing order in both zones.

Question: You see "Ã¼" instead of "ü" on a page. What happened?
Answer: The text was encoded in UTF-8 and decoded with another character set, such as Latin-1. I look for the border where the encoding is not stated: a file, a database connection or the header of the response. The data itself may still be correct.

Question: A deployment happened ten minutes before the failure. Is it the cause?
Answer: It is the first suspect, but the timing alone proves nothing. I check whether the failure really began after it, whether the change touches this area, and I test it by rolling back. If the failure remains after the rollback, I look further.
