---
title: A method for finding bugs
level: basic
---

## From a wrong result to its cause
A program gives a wrong answer. Many people now look at the code, see something suspicious, change it and run again. If it still fails, they change something else. An hour later there are five changes, nobody knows which ones matter, and the bug is still there. Debugging becomes much easier when you treat it as a search with rules.

### Three things that are called a bug

It helps to keep them apart:

1. The **defect**: a mistake in the code, for example a wrong operator.
2. The **wrong state**: when the defect runs, some value in memory becomes wrong. It may travel through many functions.
3. The **failure**: what somebody sees, such as a crash, a wrong number or a slow page.

```python
def average_age(people):
    known = [p["age"] for p in people if p["age"]]
    return sum(known) / len(people)


people = [{"age": 30}, {"age": 50}, {"age": None}]
print(average_age(people))
```

Output:
```text
26.666666666666668
```

The failure is the number 26.67, although the average of 30 and 50 is 40. The wrong state is the pair of a sum of 80 and a count of 3. The defect is `len(people)` instead of `len(known)`. You see the failure first and must walk **back** to the defect. A defect does not always lead to a failure. With complete data, this function works, and that is why nobody noticed it.

### The steps

1. **Reproduce** the failure, so that you can see it whenever you want.
2. **Make it small.** Remove everything that is not needed for it.
3. **Collect facts.** Read the message, look at the data, look at what has changed.
4. **Form a hypothesis**: one sentence that can be proven wrong. "The count includes people without an age."
5. **Test it** with the cheapest experiment. If it is wrong, you have learned something, so return to step 4.
6. **Fix the cause** and not only the visible effect.
7. **Prove it.** The failure is gone, the other tests still pass, and a new test guards this case.

### Change one thing at a time

If you change three things and the failure disappears, you do not know which one mattered, and the other two may bring new faults. Make one change, look, and undo it if it did not help. Version control makes this easy: begin with a clean state, and `git diff` shows at any time what you have touched.

### Believe the facts

The hardest part is to notice your own assumptions. "This function cannot be the problem." "The configuration is certainly loaded." If the program behaves impossibly, one of your assumptions is wrong. Write them down and check each one, beginning with the cheapest: is this really the file that runs? Is it the right version, the right database, the right environment? More than once you will find that you edited a file that is not used at all.

A useful trick is to put a deliberate error into the place, such as `raise RuntimeError("here")`. If nothing changes, this code does not run.

### Keep notes

For anything longer than half an hour, write three columns: what I tried, what I expected, what happened. It stops you from trying the same thing twice, helps after a break, and is ready when you ask somebody for help. Explaining a problem aloud from the beginning, to a colleague or only to yourself, often reveals the wrong assumption before the other person has said a word.

Set yourself a limit as well. If you have not learned anything new for an hour, change the approach or ask.

### Exercise

A report says: "The shop shows 0 items in the cart, although I added one." Write down one failure, two possible wrong states and one hypothesis with an experiment.

### Solution

- Failure: the page shows 0.
- Possible wrong states: the cart on the server is empty, or it has one item and the page reads the wrong field.
- Hypothesis: "The server has the item, and the page shows the wrong value." Experiment: open the developer tools and look at the answer of the cart request. If it contains one item, the fault is in the page, and all server code is out of the search. If it is empty, the hypothesis is wrong, and you go on with the request that adds the item.

One cheap look has cut the search area in half.

### Key points

- A defect in the code creates a wrong state, and this may become a visible failure.
- Reproduce, make small, collect facts, form a hypothesis, test it, fix, prove.
- Change one thing at a time and undo what did not help.
- When something seems impossible, one of your assumptions is wrong, so check them.

### Questions

Question: Describe how you approach a bug in code that you do not know.
Answer: I reproduce it, make the case small and read the error and the data. Then I state a hypothesis that can be proven wrong and choose the cheapest experiment, often a look at a value in the middle of the path. I repeat this until I know the cause, fix it and add a test. I note what I tried.

Question: What is the difference between a defect and a failure?
Answer: The defect is the mistake in the code. The failure is the behavior that somebody notices. Between them lies a wrong state that may travel through many functions. A defect can stay hidden for a long time if no input leads to a failure.

Question: You changed three things, and the bug is gone. Why is this not a good end?
Answer: I do not know which change helped or why, so I cannot say whether the cause is fixed or only hidden. The other changes may have side effects. I undo them and apply them one by one until I can explain the effect.

Question: What do you do when you have been stuck for an hour?
Answer: I write down what I know for certain and what I only assume, and check the assumptions. I explain the problem to somebody, change the approach, for example from reading to measuring, or take a short break. Asking early with good notes costs less than another lost afternoon.

## Reproduce the failure and make it small
"Sometimes the export is empty." You cannot search for a fault that you cannot see. And if you cannot trigger it, you cannot prove later that it is gone. So the first goal is always a recipe that leads to the failure every time.

### Collecting the circumstances

Ask about these points, or read them from the logs:

- **Input**: the exact data, not a description of it.
- **Version**: of the program, the browser, the libraries, the data.
- **Settings**: language, time zone, feature switches, environment variables.
- **State**: what was done before? A new or an old account? An empty or a full cache?
- **Time and load**: always, at midnight, with many users?
- **What is different** where it works?

The last question is the strongest one. If it fails for user A and works for user B, compare the two. If it worked last week, compare the versions.

### Bring it to your machine

Try the way from expensive to cheap: first in the environment where it happened, then on a test system with the same data, then on your computer, and at the end as a small script or a test. Each step makes a round faster. A round of five seconds lets you try a hundred ideas in the time in which a round of ten minutes allows one.

### Make it small

A small case shows its cause nearly by itself. Remove parts as long as the failure stays. This even works automatically:

```python
def parse(rows):
    return [int(row.split(";")[1]) for row in rows]


def fails(rows):
    try:
        parse(rows)
    except ValueError:
        return True
    return False


def shrink(rows):
    size = len(rows) // 2
    while size:
        for start in range(0, len(rows), size):
            smaller = rows[:start] + rows[start + size:]
            if smaller and fails(smaller):
                rows = smaller
                break
        else:
            size //= 2
    return rows


rows = [f"item{n};{n * 3}" for n in range(1000)]
rows[617] = "item617;1 851"
print(len(rows), "->", shrink(rows))
```

Output:
```text
1000 -> ['item617;1 851']
```

The function removes blocks, first large ones and then small ones, and keeps every smaller list that still fails. In the end one line of 1000 is left, and you see the space in the number. By hand you do the same: delete half of the file and try again.

Small also means: without the database, without the login, without the page, if the failure stays. But check that it is still the **same** failure. While making things small, people easily create a new one.

### When it does not want to appear

If the failure comes only sometimes, look for what differs between the runs: the time, the order of parallel steps, random numbers, the content of a cache, the first call after a start. Then try to make it more frequent. Run the case in a loop, with more load, with a slower machine. A failure in one of ten runs is already good to work with. Note the rate, so that you can prove the repair: if it was 10 percent before, then 5 good runs prove nothing, but 100 good runs do.

```python
for runs in (5, 20, 50, 100):
    print(runs, f"{100 * 0.9 ** runs:.2f}%")
```

Output:
```text
5 59.05%
20 12.16%
50 0.52%
100 0.00%
```

This is the chance that an **unrepaired** fault with a rate of 10 percent stays invisible by luck. After five good runs, it is still more likely than not that you would see nothing.

If you cannot reproduce it at all, improve the evidence instead: more log lines at the suspicious place, the values of the input, an ID for each request. Then wait for the next time, prepared.

### Turn it into a test

The small case is nearly a test already. Write it before the repair and see it fail. After the repair it passes, and it stays in the suite.

### Exercise

A report crashes for one customer only. You have a copy of the customer's 40,000 orders. Describe how you get to a small case in less than 20 runs.

### Solution

Run the report with the first half of the orders. If it crashes, keep this half, otherwise take the other one. Each run halves the rest, so 40,000 orders need about 16 runs to come down to one, because 2 to the power of 16 is 65,536. If neither half crashes alone, the failure needs two orders together, or their number. Then remove smaller blocks, as the program above does. The last order shows the special value. Replace its personal data before you put it into a test.

### Key points

- Without a recipe for the failure you can neither search well nor prove a repair.
- Compare a case that fails with a similar one that works.
- Cut the input in halves until only what is needed remains, and check that it is the same failure.
- For rare failures, raise their rate and note it, so that you know how many good runs are a proof.

### Questions

Question: Why should you be able to reproduce a bug before you try to fix it?
Answer: A reliable way to trigger it is the only way to know that the change really fixed it. It also makes each experiment fast, and it gives me a small case to study and a test to keep.

Question: A bug appears in about 10 percent of the runs. After your change, five runs were good. Is it fixed?
Answer: That proves almost nothing. With a rate of 10 percent, five good runs happen by chance in about 59 percent of cases. I would run it at least fifty to a hundred times and also be able to explain why the change removes the cause.

Question: A customer reports a failure that you cannot reproduce. What do you do?
Answer: I collect the exact input, version, settings, time and request ID, and compare with a similar case that works. I try with a copy of the data or in the same environment. If it still does not appear, I add log output at the suspicious place and wait for the next case with better evidence.

Question: What is the benefit of a minimal example?
Answer: Everything that is left is needed for the failure, so the cause is often visible at once. It runs fast, can be shown to others without the whole project and becomes a test. Making it small also tests my assumptions about what matters.

## Reading error messages and stack traces
A program stops and prints thirty lines. Many beginners look away and begin to search in the code. But these lines usually name the place, the type of the problem and the way that led there. Reading them well is the cheapest skill in debugging.

### The parts of a trace

A **stack trace** lists the functions that were running, each one called by its neighbor. Here is one from Python:

```text
Traceback (most recent call last):
  File "cart.py", line 17, in <module>
    print(cart_total(lines))
          ~~~~~~~~~~^^^^^^^
  File "cart.py", line 9, in cart_total
    total += line_total(line)
TypeError: unsupported operand type(s) for +=: 'int' and 'str'
```

Read it in this order:

1. **The last line**: the type and the message. A number and a text were added.
2. **The frame next to it** in your own code: `cart_total`, line 9.
3. **The way there**: who called this function, and with what?

In Python the newest call is at the bottom. In Java, JavaScript, C# and most other languages it is at the **top**:

```text
TypeError: Cannot read properties of undefined (reading 'reduce')
    at total (file:///shop/order.mjs:2:22)
    at print (file:///shop/order.mjs:4:37)
    at file:///shop/order.mjs:5:1
```

This says: something before `.reduce` was `undefined`. Position `2:22` is line 2, column 22. In that line stands `order.items.reduce(...)`, so `order.items` was undefined, not `reduce`. JavaScript names the property that you wanted to read, not the empty thing. This confuses many people.

### The first frame that is yours

Traces often run through many library functions. The fault is rarely there. Skip them and look for the frame nearest to the error that belongs to **your** code. There you see which value you handed over.

But remember: the place of the crash is not always the place of the defect. In the example above, line 9 is correct. The wrong value `"5"` came from the data, perhaps from a form that nobody converted. The trace shows where the wrong state was **noticed**. Ask where the value came from.

### An error with a cause

A program may catch an error and raise another one. Then you see a chain:

```text
Exception in thread "main" java.lang.IllegalStateException: bad quantity
	at Main.parse(Main.java:4)
	at Main.main(Main.java:6)
Caused by: java.lang.NumberFormatException: For input string: "two"
	at java.base/java.lang.Integer.parseInt(Integer.java:662)
	at Main.parse(Main.java:3)
```

In Java, go to the **last** `Caused by`. That is the original problem. In Python, the original error is printed first, followed by `The above exception was the direct cause of the following exception`. If it says `During handling of the above exception, another exception occurred`, the second error happened inside the error handling, which is often a fault of its own.

### Errors that say little

| Message | Usual meaning |
|---|---|
| `None` has no attribute, null reference | a function returned nothing, or a search found nothing |
| `KeyError`, `undefined` | the data has another shape than you think |
| index out of range | an empty list, or one step too far |
| module or class not found | wrong environment or path, not wrong code |
| connection refused | nothing listens there: wrong address or port, or the service is down |
| timeout | something was reached but did not answer in time, or packets are dropped |
| permission denied | another user or another mode than you think |
| segmentation fault | access to memory that does not belong to the program |

Read numbers and names in messages carefully. `File not found: config.yml` while your file is called `config.yaml` is the whole answer, and people look past it.

### When many errors appear

A compiler reports 40 errors after one missing bracket. A service logs hundreds of errors after its database is gone. Begin with the **first** one. The others are often its consequences. In logs, search backward to the moment at which everything was still fine.

### Do not swallow errors

This makes later debugging nearly impossible:

```python
def load_price(text):
    try:
        return float(text)
    except Exception:
        return 0


print(load_price("12.50"), load_price("12,50"), load_price(None))
```

Output:
```text
12.5 0 0
```

A wrong price of 0 now travels through the system, and no trace shows where it began. Catch only errors that you expect and can handle, and let the rest stop the program or log it with its trace.

### Exercise

What does this trace tell you, and where do you look first?

```text
  File "report.py", line 31, in main
    send(build(rows))
  File "report.py", line 12, in build
    return template.render(user=user.name)
AttributeError: 'NoneType' object has no attribute 'name'
```

### Solution

In line 12 of `build`, `user` is `None`. The line itself is not wrong, it only expects a user. So look at where `user` gets its value in `build`, probably a search such as `find_user(...)` that returned nothing. Then ask why: is the ID wrong, was the user deleted, or is the search looking in the wrong place? The repair may be a check with a clear message at the search, and not an `if user` around line 12, which would only hide the question.

### Key points

- Read type and message first, then the nearest frame in your own code, then the way there.
- Python prints the newest call at the bottom, most other languages at the top.
- With chained errors, the original cause is what counts.
- The crash shows where a wrong value was noticed, not where it was created.
- Begin with the first error, and never swallow errors silently.

### Questions

Question: Where do you look first in a stack trace, and why may the fix belong somewhere else?
Answer: At the error type and message, then at the nearest frame in my own code. The fix may belong earlier, because the wrong value may have been created in another function and only caused the crash here. I follow the value back to its origin.

Question: What does "Cannot read properties of undefined (reading 'name')" mean?
Answer: The code wanted to read the property name of something that is undefined. So the thing in front of .name is missing, not the name itself. I check where this object comes from, for example a search without a result or an answer that has not arrived yet.

Question: What is the meaning of "Caused by" in a Java stack trace?
Answer: An exception was caught and wrapped into another one. The trace shows the outer one first and its cause below. The last "Caused by" is the original problem, and I begin there.

Question: Why is an empty catch block harmful?
Answer: The error disappears, and the program goes on with a wrong or missing value. The failure then appears later at a place that has nothing to do with the cause, and no trace leads back. I catch only what I can handle and log everything else with its trace.

## Printing, asserting and checking assumptions
You need to see what the program **really** does, not what you believe it does. The simplest tool is a line that prints something. People laugh about it, but it works in every language, on every server and also with timing problems. Used well, it is a serious tool.

### Print with a purpose

Before you add a print, say what you expect. "Here `quantity` is 2." If the output says otherwise, you have found something. Without an expectation you only collect noise.

```python
def add_fee(price, fee):
    print(f"add_fee {price=} {fee=}")
    return price + fee


print(add_fee("5", "2"))
```

Output:
```text
add_fee price='5' fee='2'
52
```

The form `{price=}` prints the name and the value as it would look in code. So you see the quotes and know that this is a text. A plain `print(price)` shows `5` in both cases and hides the reason. Use `console.log({ price, fee })` in JavaScript, `%q` or `%#v` in Go and `{:?}` in Rust for the same effect.

Three details make prints much more useful:

- **Mark the place**: function name, step or a number.
- **Print the length and type** of collections, not 10,000 entries.
- **Send them to the error stream** if the output of the program is read by another program.

### Where to print

Think of the path of the data: input, step 1, step 2, output. Print in the **middle**. If the value is right there, the fault is after it, otherwise before it. Two or three such looks find the place faster than thirty prints everywhere.

### Invisible differences

Some values look equal and are not:

```python
a = "Total"
b = "Total "
c = "Tοtal"
print(a == b, a == c)
print(repr(b), ascii(c))
print(0.1 + 0.2, f"{0.1 + 0.2:.2f}")
```

Output:
```text
False False
'Total ' 'T\u03bftal'
0.30000000000000004 0.30
```

The second text has a space at the end. In the third one, the letter o is a Greek letter. `repr` and `ascii` show what the screen hides. The last line shows the opposite danger: a rounded output looks right although the value is not. When you compare, look at the exact form.

### Assert what you believe

An **assertion** states something that must be true at this point. If it is not, the program stops **there**, near the cause.

```python
def split_bill(cents, people):
    share, rest = divmod(cents, people)
    parts = [share] * people
    parts[0] += rest
    assert sum(parts) == cents, f"lost {cents - sum(parts)} cents"
    return parts


print(split_bill(1000, 3))
```

Output:
```text
[334, 333, 333]
```

Unlike a print, an assertion can stay in the code. It says to every reader: this always holds. Use it for mistakes of the program, not for wrong input of users, which needs a normal check with a clear message. In Python, `python -O` removes assertions, and in Java they are off unless you start with `-ea`. So never put work into them that the program needs.

### Clean up

Debugging output that stays in the code confuses the next person and may write secrets into logs. Before a commit, look at `git diff` and remove it. Lines that would help again should become proper log messages with a level.

### Print or debugger?

| Print | Debugger |
|---|---|
| when you know what you want to see | when you do not know yet |
| for many repetitions and long runs | for one place with many values |
| on servers where you cannot stop | on your own machine |
| for timing problems | when a stop does no harm |

A print changes the program less than a debugger, but it changes it too. Output takes time, and this can hide a timing fault.

### Exercise

A function should return the number of open orders. It returns 0, although there are three. Add two prints that show within one run where they are lost.

```python
def open_orders(orders, today):
    recent = [o for o in orders if o["day"] >= today]
    return len([o for o in recent if o["status"] == "Open"])
```

### Solution

```python
def open_orders(orders, today):
    recent = [o for o in orders if o["day"] >= today]
    print(f"{len(orders)=} {len(recent)=} {today=}")
    print({o["status"] for o in recent})
    return len([o for o in recent if o["status"] == "Open"])


orders = [{"day": "2031-05-02", "status": "open"}] * 3
print(open_orders(orders, "2031-05-01"))
```

Output:
```text
len(orders)=3 len(recent)=3 today='2031-05-01'
{'open'}
0
```

The first line shows that the date filter keeps all three. The second shows the real values of the status, and `open` is not `Open`. The set of all different values is a very good thing to print when a comparison never matches.

### Key points

- Say what you expect before you print, and print in the middle of the path.
- Show values in their exact form, with quotes and type.
- Assertions stop the program near the cause and may stay in the code.
- Remove temporary output before you commit.

### Questions

Question: Is debugging with print statements bad practice?
Answer: No. It is quick, works everywhere and is good for long runs, servers and timing problems. A debugger is better when I do not know which value matters, because I can look at everything at one stop. I remove temporary prints or turn them into proper log messages.

Question: Two strings look the same on the screen, but the comparison is false. What do you check?
Answer: Spaces or line breaks at the ends, different capitals, and characters that only look alike, such as a Greek letter or a special space. I print them with repr or as character codes and compare the lengths.

Question: What is an assertion, and when do you not use it?
Answer: It states a condition that must hold at this point and stops the program near the cause if it does not. I do not use it for checking user input or for needed work, because assertions can be switched off, for example with python -O or by default in Java.

Question: How do you choose the places for debug output?
Answer: I follow the path of the data and look at the middle first. If the value is right, the fault comes later, otherwise earlier. Each look halves the area. I also print the input exactly as it arrives, because many faults begin there.
