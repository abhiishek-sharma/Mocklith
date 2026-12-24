---
title: Worked cases and interview preparation
level: advanced
---

## Two cases step by step: wrong data
Methods are easier to understand when you see them at work. This lesson follows two searches from the report to the lasting repair. At each step, stop reading for a moment and decide what you would do next.

### Case 1: the total that does not fit

The report: "Since this week some invoices are too low. Not all." There is an example: three lines with 20, 20 and 15, and the total is 35 instead of 55.

**Facts.** The difference is 20. There is a line with 20, and it appears twice. A second example: 8, 5, 8, 8 gives 13 instead of 29. The missing part is 16, twice 8.

**Hypothesis.** "Equal lines are counted only once." It explains both examples and predicts that invoices with only different prices are right. A look at ten right invoices confirms it: none has two equal prices.

**Where?** Total and lines are both on the invoice, and the lines are right. So the fault is between loading the lines and showing the sum. "Since this week" points to the last release. A bisect with a check for `[20, 20, 15]` names a commit with the title "Remove duplicate lines":

```python
def invoice_total(lines):
    unique = {(line["price"], line["quantity"]) for line in lines}
    return sum(price * quantity for price, quantity in unique)


lines = [
    {"id": 1, "price": 20, "quantity": 1},
    {"id": 2, "price": 20, "quantity": 1},
    {"id": 3, "price": 15, "quantity": 1},
]
print(invoice_total(lines))
```

Output:
```text
35
```

**Why was it written?** The message of the commit says that some lines came twice from the database. So simply undoing the commit would bring back the older fault. The question is now why lines came twice. The query had a join with the table of notes, and a line with two notes appeared twice.

**Repair.** The query no longer joins the notes, and the sum again counts every line. If duplicates must be removed anywhere, then by `id`, because this is what makes a line unique.

**Prevention.** Two tests: an invoice with equal lines, and one with a line that has two notes. The wrong invoices of this week are found with a query and corrected.

The lesson: a repair without understanding (removing duplicates) had created the next fault.

### Case 2: the user who cannot sign in

The report: "One customer gets an error 500 at login. Everyone else is fine."

**Facts.** The log with the request ID shows this:

```text
ERROR login failed user=8812
  File "session.py", line 41, in restore
    theme = THEMES[settings["theme"]]
KeyError: 'solar'
```

**Compare.** What is different about user 8812? The settings of a hundred others contain `light` and `dark`. This one contains `solar`.

**Where does it come from?** Nobody can choose `solar` in the program today. In the history, `git log -S "solar"` finds two commits: one from three years ago that added the theme, and one from last week that removed it. The customer had chosen it back then.

```python
THEMES = {"light": "#ffffff", "dark": "#101010"}


def theme_color(settings):
    name = settings.get("theme", "light")
    return THEMES.get(name, THEMES["light"])


for settings in ({"theme": "dark"}, {"theme": "solar"}, {}):
    print(theme_color(settings))
```

Output:
```text
#101010
#ffffff
#ffffff
```

**Repair.** An unknown theme falls back to the default. A color is not important enough to stop a login. That is a decision, and for a currency it would be a different one.

**Is that all?** How many others have it? A query finds 212 users who have not signed in since last week. A migration sets their theme to `light`.

**Prevention.** The deeper cause: a value was removed from the code while it still stood in the data. The rule for the team is to look at the stored values before removing something, and the test data now contains an old account with strange settings.

### What both cases have in common

- The first examples were compared until a pattern appeared.
- The history gave the reason, not only the place.
- The first repair that came to mind would have been wrong or incomplete.
- The wrong data was cleaned up as well.

### Exercise

A third case: "The export contains 1000 rows. According to the page there are 1240 orders." No error in the log. Write down your first hypothesis, the check and a possible repair.

### Solution

The round number is the hint. 1000 is probably a limit: of the query, of the interface that the export calls, or the size of a page. Check: does a customer with 1500 orders also get exactly 1000 rows, and one with 900 gets all of them? Then search for `1000` in the code and look at the description of the interface. Probably it returns pages of at most 1000 entries, and the export reads only the first. The repair goes through all pages until none is left. The test uses 1001 entries, one more than the limit. In addition, the export should compare its number of rows with the expected number and report a difference, so that the next such fault is not silent.

### Key points

- Collect several examples and look for what they share.
- Ask why the faulty code was written, before you remove it.
- Compare the failing user or record with working ones.
- Round numbers such as 1000 point to limits.
- Clean up wrong data and add the missing kind of test case.

### Questions

Question: One single user cannot sign in, and all others can. How do you begin?
Answer: I find the request in the log and read its error. Then I compare the data of this user with others, since the code is the same for all. Usual reasons are old or incomplete records, special characters, or settings that no longer exist. After the repair I look for others with the same data.

Question: You find that a commit caused the fault. Do you just revert it?
Answer: In an outage yes, if it is safe. But then I read why the change was made. It may have solved another problem, which would come back with the revert. The final repair must satisfy both, and tests should cover both cases.

Question: An export always stops at exactly 1000 rows. What do you suspect?
Answer: A limit. Either the query has one, or the interface returns pages of 1000 entries and the program reads only the first. I check it with one more row than the limit and make the program read all pages.

## Two cases step by step: slow and sometimes
The second pair of cases is of a kind that people fear: something is slow only at certain times, and something fails only now and then. The method stays the same, but the evidence comes from measurements.

### Case 3: slow every full hour

The report: "Every hour the application is slow for about two minutes."

**Facts.** The chart of the p95 shows peaks at 09:00, 10:00 and 11:00, from 200 milliseconds to 3 seconds. The number of requests does not change. The processor of the application servers is idle in this time. So the program waits.

**Where?** A trace from the peak shows one step with nearly all the time: a query on the table of orders, which normally needs 5 milliseconds.

**Hypothesis.** "Something that starts every full hour blocks the database." The regularity points to a scheduled job. The list of jobs contains two that begin at minute 0: sending mails and a statistics job.

**Experiment.** Look at the active queries of the database during the next peak, before anything is changed. It shows the statistics job with one long running `UPDATE orders SET ...` over all rows, and behind it a line of waiting updates from the application.

**Cause.** The job changes 400,000 rows in one transaction. Until it ends, the rows stay locked, and everybody who wants to change one of them must wait.

**Repair.** The job works in blocks and ends the transaction after each one, so that nobody waits long:

```python
import sqlite3

db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE orders (id INTEGER PRIMARY KEY, counted INTEGER)")
db.executemany("INSERT INTO orders VALUES (?, 0)", [(n,) for n in range(1, 2501)])

blocks = 0
while True:
    with db:
        changed = db.execute(
            "UPDATE orders SET counted = 1 WHERE id IN"
            " (SELECT id FROM orders WHERE counted = 0 LIMIT 1000)"
        ).rowcount
    if changed == 0:
        break
    blocks += 1
left = db.execute("SELECT COUNT(*) FROM orders WHERE counted = 0").fetchone()[0]
print(blocks, "blocks,", left, "left")
```

Output:
```text
3 blocks, 0 left
```

`with db` ends the transaction after each block. If the job stops in the middle, it goes on later with the rest, because the finished rows are marked.

**Proof.** The next full hour passes without a peak. **Prevention:** an alarm for transactions that run longer than 30 seconds, and jobs no longer all start at minute 0.

### Case 4: the test that fails on Mondays

The report: "The build is red about every Monday morning. When we run it again in the afternoon, it is green."

**Facts.** The list of builds shows failures on Monday between 5:30 and 9:00, never later. The failing test checks that "orders of this week" contains an order that was created **three hours ago**.

**Hypothesis.** On Monday morning, three hours ago can still be Sunday, and so last week. This would explain failures until 3:00. But they go on until 9:00. The hypothesis is good, and it does not fit all facts. So something is missing.

**The missing piece.** The developers are in India, 5 hours and 30 minutes ahead of UTC. The build server runs in UTC. In the test, the week begins on Monday at 0:00 **UTC**, which is 5:30 in India. Until 3:00 UTC, which is 8:30 in India, the order lies in the last week. A build that starts at 8:30 and takes half an hour reports its failure at 9:00. Now everything fits, also the beginning at 5:30: before it, server time was still Sunday, and "this week" was the old one.

```python
from datetime import datetime, timedelta, timezone


def start_of_week(now):
    day = now.replace(hour=0, minute=0, second=0, microsecond=0)
    return day - timedelta(days=now.weekday())


for hour in (2, 4):
    now = datetime(2031, 5, 5, hour, tzinfo=timezone.utc)
    order = now - timedelta(hours=3)
    print(now.strftime("%A %H:%M"), order >= start_of_week(now))
```

Output:
```text
Monday 02:00 False
Monday 04:00 True
```

**Repair.** The test uses a fixed time, once on a Wednesday and once on Monday at 0:30, where the expected result differs. **A further question:** which week does the *product* mean? For customers in India, the week also began at 0:00 UTC, so their Monday morning orders were counted in the old week. The flaky test had pointed to a real fault in the product.

### What to take from it

A hypothesis that explains 80 percent of the facts is not finished. The rest is often the most interesting part. And "it is only the test" was said in this team for three months.

### Exercise

"Uploads fail sometimes, mostly from our office, seldom from home." Small files always work. Name three hypotheses, and an experiment that separates them.

### Solution

- **A time limit.** The office line is shared and slow for uploads, and the server or a proxy ends requests after 60 seconds. Prediction: failures always come after the same time, whatever the size.
- **A size limit** in the proxy of the office. Prediction: failures from a certain size on, at once and independent of the speed.
- **One of several servers** has another setting. Prediction: the same file fails or works by chance, and the server name in the answer differs.

Experiment: upload files of 1, 5, 20 and 50 MB from the office, three times each, and note duration, status and the server that answered. The pattern in this table separates all three at once.

### Key points

- Regular times point to scheduled jobs.
- If the processor is idle and requests are slow, look for what they wait for.
- A hypothesis must explain all facts, also the inconvenient ones.
- A flaky test can show a real fault in the product.
- Design experiments whose result separates several hypotheses.

### Questions

Question: An application is slow for two minutes every hour. How do you search?
Answer: The regularity points to a scheduled job. I look at traces and at the active queries and locks during the peak. If a job holds locks in one long transaction, I let it work in small blocks with a commit after each one, and I spread the start times.

Question: Your hypothesis explains most of the observations, but not all. What do you do?
Answer: I do not accept it yet. Either a part is missing, such as a time zone, or there is a second cause. I look at exactly the cases that do not fit, because they carry the most information.

Question: A test fails only on certain days. What are likely reasons?
Answer: It uses the real date: weekends, the start of a week or month, a leap day, or a time zone difference between the machines. I give the code a fixed time and test both sides of the limit. Then I check whether the product itself has the same fault.

## Interview preparation for debugging
Companies ask about debugging because it shows how somebody thinks. There are three forms: questions about your experience, a described situation, and a broken program in front of you. In all three, the way counts more than the speed.

### The question about experience

"Tell us about the hardest bug that you have found." Prepare one real story of about two minutes in this order:

1. **Situation**: what did users see, and how bad was it?
2. **Search**: which facts, which wrong idea, and which step brought the turn?
3. **Cause**: in two sentences that somebody without knowledge of your system understands.
4. **Repair and prevention**: what did you change so that this kind of fault does not come back?
5. **Lesson**: what do you do differently today?

Do not hide the wrong idea. It makes the story believable, and you can show how you noticed it. Choose a bug that you found yourself, since they will ask for details.

### The described situation

"The website is slow. What do you do?" The wrong answer is a list of guesses. Ask first: since when, for whom, which pages, what changed? Then say what you would measure and what each result would mean. The interviewer usually plays along and gives you facts. Here is a frame that always fits:

```text
1 Effect:   who is affected, how much, since when? stop the damage?
2 Change:   release, configuration, data, load, time?
3 Halve:    browser, network, server, database?
4 Measure:  metric, trace, log at this place
5 Test:     one hypothesis, one experiment
6 Repair:   cause, proof, test, alarm
```

### The broken program

You get code and an error. Work aloud:

```python
def second_largest(numbers):
    largest = second = 0
    for n in numbers:
        if n > largest:
            largest = n
        elif n > second:
            second = n
    return second


print(second_largest([3, 9, 5]), second_largest([5, 9]), second_largest([-1, -2]))
```

Output:
```text
5 0 0
```

"The first result is right, 5. For `[5, 9]` I expect 5 and get 0. I go through it: 5 becomes the largest, then 9 becomes the largest, and the 5 is lost. When a new largest number comes, the old one must become the second. And for negative numbers the start value 0 is wrong, because no number is larger than 0." Then repair **both** and name further cases: equal numbers, one number, an empty list.

```python
def second_largest(numbers):
    unique = sorted(set(numbers), reverse=True)
    if len(unique) < 2:
        raise ValueError("needs two different numbers")
    return unique[1]


print(second_largest([3, 9, 5]), second_largest([5, 9]), second_largest([-1, -2]))
```

Output:
```text
5 5 -2
```

Say what the simpler version costs: sorting instead of a single pass. For most uses that does not matter.

### What interviewers notice

| Good sign | Bad sign |
|---|---|
| reads the error completely | changes code after three seconds |
| says a hypothesis before each step | "let me just try this" |
| makes the case smaller | reads all files from the top |
| admits "I do not know, I would look it up like this" | invents an answer |
| adds a test at the end | stops as soon as it runs |

### Exercise

"Our mobile app shows an old balance after a payment. Sometimes for a minute, sometimes longer." Answer with the frame above.

### Solution

Effect: all users or only some, only the display or also the stored balance? The stored one matters most, so I would check it first. Change: is it new since a release of the app or the server? Halve: does the server already send the old balance? One look at the answer after a payment decides it. If yes, I suspect a cache or a copy of the database that is behind. If no, the app keeps its own value and does not load again. Measure: the age of the cache entry, the delay of the copy, the log of the requests of the app. Test: read the balance directly from the main database, and compare. Repair: after a payment, delete the cache entry or read once from the main database. As a safety net, the app shows the time of the balance. Test: pay and read at once. Alarm: a metric for the delay of the copy.

### Key points

- Prepare one real story with a wrong idea, the turn and the lesson.
- Ask about effect, time and changes before you guess.
- Say each hypothesis aloud together with the experiment.
- After the first fault, look for the second one and for missing cases.

### Questions

Question: Tell me about a difficult bug that you solved.
Answer: A good answer describes the effect on users, the facts, a first idea that turned out wrong, and the observation that led to the cause. Then it names the repair and what was changed to prevent it, such as a test, an alarm or a safer design. It is short, honest and clear for people who do not know the system.

Question: A user says that the application does not work. What do you ask?
Answer: What they wanted to do, what they did step by step, what happened and what they expected. Then since when, whether it happens every time, on which device and with which account, and whether others have it too. The time and a request ID or a screenshot let me find the case in the logs.

Question: You have a hundred thousand lines of unknown code and a failing request. How do you find the place?
Answer: I do not read the code from the top. I take the error or an exact text from the answer and search for it, follow the route of the request to its handler, or set a breakpoint there. The stack trace or a distributed trace shows the path. Then I look at the data in the middle and halve the path.

Question: How do you debug something that a third party library does wrong?
Answer: First I prove that it is the library, with a minimal program that uses only it. I check the version, its list of changes and known issues, and try the versions before and after. Then I choose: another version, a workaround with a comment and a test, or a report with my minimal program.

Question: When do you ask for help?
Answer: When I have learned nothing new for about an hour, or at once if users are affected and somebody else knows the area. I bring what I know, what I have tried and what I assume. Often the answer becomes clear while I write this down.
