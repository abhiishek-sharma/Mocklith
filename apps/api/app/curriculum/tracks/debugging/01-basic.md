---
title: The basics
level: basic
---

## Reproduce the bug first
Before you change anything, find steps that make the bug happen every time. Without them you cannot tell whether your fix worked or the problem just did not show up. Write down the input, the version and the settings. Then make the example smaller: remove data and steps until only what is needed remains. A small example often shows the cause by itself, and it can become an automated test that stops the bug from coming back. The trap is to edit code after one look at the report. You may fix something that was never broken.

```python
def average(values):
    return sum(values) / len(values)


for sample in ([4, 6], [5], []):
    try:
        print(sample, average(sample))
    except ZeroDivisionError as error:
        print(sample, "fails:", error)
```

Output:
```text
[4, 6] 5.0
[5] 5.0
[] fails: division by zero
```

### Key points

- A reliable way to trigger it is the only way to know that your change really fixed it.

### Questions

Question: Why should you be able to reproduce a bug before you try to fix it?
Answer: A reliable way to trigger it is the only way to know that your change really fixed it. It also gives you a small case to study and a test to keep.

## Reading a stack trace
A stack trace shows which functions were running when an error happened and which line each had reached. Read the error type and message first, because they say what went wrong. In Python the message and the failing line are at the bottom, while Java and JavaScript put them at the top. Next, look for the frame nearest the error that belongs to your own code, not to a library. That is usually the best place to start. The line that crashed is not always the line that is wrong. A bad value may have been created much earlier and only used here.

```text
Traceback (most recent call last):
  File "shop.py", line 12, in <module>
    print_receipt(order)
  File "shop.py", line 7, in print_receipt
    print("Total: " + order["total"])
TypeError: can only concatenate str (not "int") to str
```

### Key points

- Start at the bottom, with the error message and the last frame in your own code.

### Questions

Question: Where do you look first in a Python stack trace, and why may the fix belong somewhere else?
Answer: Start at the bottom, with the error message and the last frame in your own code. The fix may belong earlier, because the wrong value could have been created in another function and only caused the crash here.

## Prints and breakpoints
You need to see what the program really does, not what you believe it does. A print statement is quick and works anywhere, but you must decide in advance what to show and run again for each new question. A breakpoint pauses the program so you can look at every variable, step line by line and go up the call stack. In Python, `breakpoint()` opens the debugger at that line. In JavaScript, `debugger;` pauses when developer tools are open. Print the value and its type, since `5` and `"5"` look the same when printed. Remove these lines before you commit.

```python
def add_fee(price, fee):
    print(f"{price=} {fee=}")
    return price + fee


print(add_fee("5", "2"))
```

Output:
```text
price='5' fee='2'
52
```

### Key points

- It helps when you do not yet know which value matters.

### Questions

Question: When does a breakpoint help you more than a print statement?
Answer: It helps when you do not yet know which value matters. The program pauses and you can inspect every variable, step through the code and look at the callers without editing and running again.
