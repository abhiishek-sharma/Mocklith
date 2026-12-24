---
title: Working with a debugger
level: basic
---

## Stop, look and step
A print shows one value that you chose before the run. If you then want to see another one, you change the code and run again. A **debugger** stops the program in the middle. You look at every variable, go to the caller, run single lines and ask new questions, all in one run. It is the best tool when you do not know yet what you are looking for.

### Starting it

In most editors you click beside a line number to set a **breakpoint** and start the program with "Debug". Each language also has a debugger for the terminal: `pdb` for Python, `gdb` and `lldb` for C, C++ and Rust, `dlv` for Go, `node inspect` for Node. The words and ideas are the same everywhere. This lesson uses `pdb`, because every Python has it.

```python
# cart.py
def line_total(line):
    price, quantity = line["price"], line["quantity"]
    return price * quantity


def cart_total(lines):
    total = 0
    for line in lines:
        total += line_total(line)
    return total


lines = [{"price": 2, "quantity": 3}, {"price": "5", "quantity": 2}]
print(cart_total(lines))
```

This crashes with a `TypeError` in `cart_total`. Put the word `breakpoint()` into a line, or start the whole program under the debugger with `python -m pdb cart.py`. A session looks like this:

```text
(Pdb) break line_total
Breakpoint 1 at /work/cart.py:3
(Pdb) continue
> /work/cart.py(3)line_total()
-> price, quantity = line["price"], line["quantity"]
(Pdb) p line
{'price': 2, 'quantity': 3}
(Pdb) continue
> /work/cart.py(3)line_total()
-> price, quantity = line["price"], line["quantity"]
(Pdb) p line
{'price': '5', 'quantity': 2}
(Pdb) up
> /work/cart.py(10)cart_total()
-> total += line_total(line)
(Pdb) p total
6
```

At the second stop you see the text `'5'` where a number should be. `'5' * 2` is `'55'` in Python and gives no error. Only the addition fails. So the crash was one step after the wrong result.

The line after `->` is the one that will run **next**. It has not run yet. People often look at a variable on this line and wonder why it has no value.

### The commands

| Command | Short | Effect |
|---|---|---|
| `next` | `n` | run this line, do not go into functions |
| `step` | `s` | go into the function that is called |
| `return` | `r` | run until the present function returns |
| `continue` | `c` | run until the next breakpoint |
| `until 20` | `unt 20` | run until line 20, good for leaving a loop |
| `where` | `w` | show the call stack |
| `up`, `down` | `u`, `d` | move to the caller and back |
| `p expr`, `pp expr` | | print a value, `pp` in a readable form |
| `list`, `longlist` | `l`, `ll` | show the code |
| `break 9`, `clear` | `b`, `cl` | set and remove breakpoints |
| `quit` | `q` | end the program |

In editors, the same things are called Step Over, Step Into, Step Out and Continue.

### Look at the stack

The **call stack** is the list of functions that have not finished yet. Each has a **frame** with its own local variables. `up` takes you to the caller, and you see what it handed over. This is the greatest strength of a debugger. The crash happens deep in a library, and with a few steps up you are in your own code with all its values.

### Try things while it is stopped

You can type any expression, call functions and change values:

```text
(Pdb) p type(line["price"])
<class 'str'>
(Pdb) !line["price"] = 5
(Pdb) continue
```

So you can test a hypothesis at once: "If the price were a number, everything would be right." The exclamation mark says that this is Python and not a command. Be careful with functions that have effects, such as saving something.

### A good way to work

1. Say your hypothesis and choose the line where it can be seen.
2. Stop there, not at the start of the program. Stepping through a thousand lines leads to nothing but boredom.
3. Compare what you see with what you expect.
4. If it is right, set the next breakpoint further on. If not, go up or earlier.

### Exercise

A function `last_word(text)` returns the wrong word for some texts. You stop in it. Write the commands to show the text exactly, see who called the function and with what, run to its end, and see the result.

### Solution

```text
(Pdb) p text
'thank you '
(Pdb) where
(Pdb) up
(Pdb) p message
(Pdb) down
(Pdb) return
--Return--
> /work/words.py(2)last_word()->''
```

`p` shows quotes and with them the space at the end. `return` stops just before the function goes back and prints the result after `->`. The empty result fits the hypothesis that the function splits at single spaces, so that the last part is empty.

### Key points

- A debugger stops the program and lets you ask new questions without a new run.
- The marked line has not run yet.
- Step over runs a line, step into goes inside, step out finishes the function.
- Go up the call stack to see which values the caller handed over.
- Stop near the suspicious place instead of stepping from the beginning.

### Questions

Question: When does a breakpoint help you more than a print statement?
Answer: When I do not know yet which value matters. The program pauses, and I can look at every variable, go up to the callers, try expressions and step on without editing and running again. For long loops or timing problems, output is often better.

Question: What is the difference between step over, step into and step out?
Answer: Step over runs the present line completely, including the functions that it calls. Step into goes to the first line of the called function. Step out runs until the present function returns to its caller.

Question: What can you see in the call stack?
Answer: All functions that are active at the moment, from the present one to the start of the program, each with its line and its local variables. I use it to see who called a function and with which values, because a wrong value often comes from a caller.

Question: You stop at a line and the variable that it assigns has an old value. Is the debugger wrong?
Answer: No. The marked line is the next one to run, and it has not been executed. After one step over, the new value is there.

## Conditional breakpoints, watchpoints and post-mortem
A normal breakpoint in a loop that runs ten thousand times is no help. You press Continue until your finger hurts and then miss the right moment. Debuggers have better ways to stop exactly when it becomes interesting.

### Stop only if

A **conditional breakpoint** has an expression and stops only when it is true. In editors, right-click the breakpoint and enter the condition. In `pdb` it stands after the comma:

```text
(Pdb) break 4, not isinstance(price, int)
(Pdb) break charge, order_id == 981
(Pdb) ignore 1 499
```

The last command skips breakpoint 1 for 499 times and stops at the 500th. In code you can write the condition yourself: `if order["price"] < 0: breakpoint()`.

The condition is checked each time the line is reached. In code that runs millions of times this can slow the program down a lot. In this case a condition in the code itself is faster.

### Print without stopping

A **logpoint** prints a message when the line is reached and goes on. Editors and browsers offer it. It is a print that never lands in the source, so you cannot forget to remove it, and you do not have to restart the program.

### Who changed this value?

A field has a wrong value, and thirty functions can write to it. A **watchpoint**, also called a data breakpoint, stops when a value **changes**. `gdb` does it with `watch account->balance`, many editors with "Break on value change". Python has no such command, but you can build it for one attribute:

```python
import traceback


class Watched:
    def __set_name__(self, owner, name):
        self.name = "_" + name

    def __get__(self, obj, owner=None):
        return getattr(obj, self.name, None)

    def __set__(self, obj, value):
        caller = traceback.extract_stack(limit=2)[0]
        print(f"{self.name[1:]} = {value!r} in {caller.name}")
        setattr(obj, self.name, value)


class Account:
    balance = Watched()

    def __init__(self):
        self.balance = 100


def monthly_job(account):
    account.balance = None


account = Account()
monthly_job(account)
```

Output:
```text
balance = 100 in __init__
balance = None in monthly_job
```

`Watched` is a descriptor, an object that takes over reading and writing of an attribute. Each write prints the value and the function that did it. The second line answers the question "who set this to None?". In JavaScript a `setter` or a `Proxy` does the same, and in Java editors can set a breakpoint on a field.

### Stop at every exception

An error is caught somewhere and only a vague message remains. Tell the debugger to stop when an exception is **raised**, before anybody catches it. In VS Code there are the options "Raised Exceptions" and "Uncaught Exceptions", and in the browser "Pause on caught exceptions". Expect some noise, because libraries use exceptions for normal things too.

### After the crash

**Post-mortem** debugging opens the dead program at the moment of the crash, with all its variables:

```bash
python -m pdb -c continue cart.py
pytest --pdb
```

The first command runs the program and lands in the debugger when it crashes. The second does the same for a failed test. In an interactive session, `import pdb; pdb.pm()` does it for the last error. No breakpoint is needed, and you do not have to run anything twice. Programs in C can leave a file with their memory for this, called a **core dump**.

### A program that runs elsewhere

Debuggers can connect to a process on another machine or in a container. Node is started with `--inspect`, Java with a JDWP option, Python with the package `debugpy`, Go with `dlv attach`. Two warnings: while the program is stopped, it serves **no** other requests, and its health check may fail, so that it is restarted under your hands. And whoever reaches the debug port can run any code in the process. Never open it to the network. Use a tunnel, for example `ssh -L 9229:localhost:9229 server`.

### Exercise

An import with 50,000 lines stops at one of them with `ValueError: could not convert string to float: ''`. You have the file. What is the quickest way to see the line?

### Solution

Start with `python -m pdb -c continue import.py`. The program runs until the crash and stops in the frame of the error. With `up` go to the loop and print the line and its number: `p number, row`. This takes one run and no change in the code. A breakpoint with the condition `row["price"] == ""` would also work, but then you must know already which field is empty.

### Key points

- A conditional breakpoint stops only for the interesting case, and a logpoint prints without stopping.
- A watchpoint answers who changed a value.
- Breaking on raised exceptions finds errors that are swallowed later.
- Post-mortem debugging opens the program at the crash, without a second run.
- An open debug port lets others run code, so never expose it.

### Questions

Question: A field has a wrong value and many functions can write to it. Which debugger feature fits, and why?
Answer: A watchpoint, because it pauses at the moment the field changes and shows the line and the call stack that wrote it. I do not have to guess in which function to stop. If the language has none, I replace the field by a property or setter that reports each write.

Question: What is post-mortem debugging?
Answer: Looking at a program after it has crashed, with its stack and variables at the moment of the error. In Python I start it with python -m pdb -c continue or pytest --pdb, and in C I load a core dump into gdb. It saves setting breakpoints and repeating the run.

Question: How do you debug one bad item in a loop with 100,000 rounds?
Answer: With a conditional breakpoint on the ID or on the wrong state, such as a negative price. If the condition slows the program too much, I write it into the code for the time of the search. If the bad item leads to a crash, post-mortem debugging lands there by itself.

Question: Why is it dangerous to attach a debugger to a production process?
Answer: At a breakpoint the whole process stands still, so all its users wait, and a health check may restart it. The debug port also allows anyone who reaches it to run code. I prefer logs, traces and dumps there, or an instance that has been taken out of the traffic.

## The developer tools of the browser
In a web application, a fault can be in the page, in the request or on the server. The tools in the browser show you which of the three it is. Open them with F12. You need four of the tabs almost every day.

### Network: page or server?

Always begin here. Reload the page and look at the list of requests.

| You see | The fault is probably |
|---|---|
| no request after the click | in the script of the page |
| status 4xx | in what the page sends: data, login, address |
| status 5xx | on the server |
| status 200 with wrong data | on the server, or in the data |
| status 200 with right data | in the way the page shows it |
| `(failed)` or CORS error | network, address, or a missing permission header |

Click on an entry: **Headers** shows the address and the headers, **Payload** what was sent, **Response** what came back, **Timing** where the time went. Two boxes at the top are important. "Preserve log" keeps the list when the page changes, for example after a login. "Disable cache" makes sure that you do not look at an old file. With "Copy as cURL" you get the request as a command for the terminal and can repeat it without the page. It contains your cookies, so do not paste it into a public place.

### Console: errors and experiments

Red lines are errors with a link to the source. You can also run code in the page:

```javascript
const orders = [
  { id: 1, total: 20 },
  { id: 2, total: "35" },
];
console.table(orders);
console.log(orders.filter((order) => typeof order.total !== "number"));
```

`console.table` shows lists as a table. `$0` is the element that is selected in the tab Elements, `$$("li")` finds all elements for a selector, and `copy(value)` puts something into the clipboard.

> The console shows objects **live**. If you log an object and change it later, the opened entry shows the later state. For a snapshot, write `console.log(structuredClone(order))` or `JSON.stringify(order)`.

### Sources: the debugger

Open a file with Ctrl+P, click a line number, and use the page. It stops, and you see the variables, the call stack and the same step commands as in any debugger. The word `debugger;` in the code stops too, while the tools are open. Special breakpoints save much time:

- **XHR/fetch**: stop when a request to an address with this text is sent. Then the call stack tells you **who** sends it.
- **Event listener**: stop at each click, whatever code handles it.
- **DOM change**, set in the tab Elements: stop when an element is changed or removed. This finds the script that makes your button disappear.

Built files have short names and one long line. **Source maps** lead back to your real code. If you see only unreadable code, the map is missing. The option to ignore scripts skips library code while stepping.

### Elements and Application

**Elements** shows the present page, not the file from the server. Under Styles you see which rule wins, and crossed out rules are those that lost. **Application** shows cookies, local storage and service workers. If a change "does not arrive", look here for an old service worker, or open the page in a private window. If it works there, the cause is in stored data, a cookie or an extension.

### Slow pages

The tab **Performance** records what the browser does. Long blocks marked in red are tasks over 50 milliseconds, during which the page does not react. The network tab can slow the connection down and shows how the page feels on a phone.

### Exercise

A click on "Pay" does nothing. Describe your first three looks and what each result would mean.

### Solution

1. **Console**: is there a red error at the click? Then the script broke off, and the link leads to the line.
2. **Network**: does the click create a request? If there is one with status 422, the page sent wrong data and does not show the answer. If it has 200, the server did its work and the page does not react.
3. If there is neither an error nor a request: is a handler connected at all? Select the button in Elements and look at "Event Listeners", or set an event breakpoint for clicks. An invisible element lying over the button would also explain it, and "Inspect" on the button then selects the other element.

### Key points

- The network tab tells you whether the page, the request or the server is at fault.
- Turn on "Preserve log" and "Disable cache" while searching.
- Breakpoints on requests, events and DOM changes find the code that you do not know.
- A private window shows whether stored data or an extension is the cause.

### Questions

Question: A page shows wrong data. How do you find out whether the front end or the back end is at fault?
Answer: I look at the answer in the network tab. If the data in it is already wrong, the fault is on the server or in the data. If it is right, the page processes or shows it wrongly, and I set a breakpoint where the answer is used.

Question: An element disappears from the page, and you do not know which script removes it. What do you do?
Answer: In the Elements tab I set a breakpoint for changes of the parent element. The browser stops at the moment of the removal, and the call stack shows the script. This is quicker than searching the code.

Question: Users still see the old version after a release. What do you check in the browser?
Answer: In the network tab, whether the files come from the cache or from a service worker, and which caching headers the server sends. In the Application tab I look for an old service worker. A private window shows whether stored data is the reason.

Question: You logged an object, and the console shows values that it should have only later. Why?
Answer: The console keeps a reference and reads the content when I open the entry. The object was changed in the meantime. I log a copy, for example with structuredClone or JSON.stringify, to see the state at that moment.
