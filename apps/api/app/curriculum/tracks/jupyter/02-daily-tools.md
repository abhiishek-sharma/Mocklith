---
title: Tools for daily work
level: intermediate
---

## Show tables, charts and rich results
A plain Python shell prints text. A notebook can show tables, pictures, formulas and small web pages. If you know how this works, you can also make your own objects look good.

### display and print

The last value of a cell is shown in its richest form. `print` always gives plain text. To show several things from one cell, or something inside a loop, call `display`, which is available in every notebook without an import:

```python
for shop, table in orders.groupby("shop"):
    print(shop)
    display(table.head(3))
```

### Tables

A pandas table is drawn as HTML. By default you see at most 60 rows, and longer tables are cut to the first and last five. Change this for one cell only, so that later cells are not flooded:

```python
import pandas as pd

table = pd.DataFrame({"n": range(100), "square": [i * i for i in range(100)]})
with pd.option_context("display.max_rows", 4):
    print(table)
print("limit outside:", pd.get_option("display.max_rows"))
```

Output:
```text
     n  square
0    0       0
1    1       1
..  ..     ...
98  98    9604
99  99    9801

[100 rows x 2 columns]
limit outside: 60
```

`table.style` colors and formats values without changing them, for example `table.style.format({"price": "{:.2f}"}).highlight_max("price")`. This is for people. Calculate with the original table.

### Charts

Charts of Matplotlib and of libraries built on it appear below the cell. Useful lines:

```text
%config InlineBackend.figure_format = "svg"
fig, ax = plt.subplots(figsize=(7, 3))
ax.bar(days, calls)
ax.set(title="Calls per weekday", ylabel="calls")
fig.savefig("calls.png", dpi=150)
```

`"svg"` gives sharp lines at any size, but a chart with 100,000 points becomes a huge file. Then use `"png"` or `"retina"`. Interactive libraries such as Plotly or Altair let you zoom and read values with the mouse. They store the data inside the notebook, so a large table makes a large file.

### How an object says what it looks like

When Jupyter shows an object, it asks for several versions of it: plain text, HTML, a picture and others. The method `_repr_html_` returns the HTML version. Add it to a class of your own:

```python
from html import escape


class Light:
    def __init__(self, name, ok):
        self.name, self.ok = name, ok

    def __repr__(self):
        return f"{self.name}: {'ok' if self.ok else 'PROBLEM'}"

    def _repr_html_(self):
        color = "green" if self.ok else "red"
        return f"<b style='color:{color}'>{escape(self.name)}</b>"


check = Light("Rows > 0", ok=False)
print(repr(check))
print(check._repr_html_())
```

Output:
```text
Rows > 0: PROBLEM
<b style='color:red'>Rows &gt; 0</b>
```

In a notebook, `check` on the last line shows the colored name, and in a terminal you see the text version. `escape` turns `<` and `>` into safe signs. Without it, text from your data could contain HTML and change the page.

The module `IPython.display` has helpers: `HTML("...")`, `Markdown("...")`, `Image("map.png")` and `clear_output(wait=True)`, which removes the output of the cell before the next is drawn. The last one is good for a progress view in a loop.

`Markdown` lets you mix numbers into text, so that the sentence always fits the data: `display(Markdown(f"**{late:.0%}** of orders were late."))`.

### Keep outputs small

Everything you show is stored in the file. Ten large charts and one full table make a file of many megabytes, which opens slowly and is hard to share. Show a sample, use pictures for charts with many points, and put `%%capture` as the first line of a cell whose noise nobody needs.

### Exercise

Write a class `Money(amount, unit)` that shows `1,250.00 EUR` in a terminal, and in a notebook the same text aligned to the right in a `div`. Print both versions for 1250.

### Solution

```python
class Money:
    def __init__(self, amount, unit):
        self.amount, self.unit = amount, unit

    def __repr__(self):
        return f"{self.amount:,.2f} {self.unit}"

    def _repr_html_(self):
        return f"<div style='text-align:right'>{self!r}</div>"


value = Money(1250, "EUR")
print(repr(value))
print(value._repr_html_())
```

Output:
```text
1,250.00 EUR
<div style='text-align:right'>1,250.00 EUR</div>
```

Both methods share one text, so they cannot drift apart. `unit` comes from your own code here. If it came from data, it would have to go through `escape`.

### Key points

- `display` shows several results from one cell in their richest form.
- `_repr_html_` decides how an object looks in a notebook.
- Limit rows for one cell with `option_context`.
- Outputs are stored in the file, so keep them small.
- Escape text from data before you put it into HTML.

### Questions

Question: What is the difference between print and display?
Answer: `print` writes the text version of an object. `display` asks the object for richer versions, such as HTML or a picture, and shows the best one. The last expression of a cell is shown with `display`.

Question: How does a DataFrame appear as a formatted table?
Answer: It has a method `_repr_html_` that returns an HTML table. The kernel sends plain text and HTML, and the editor shows the richest version it can draw. Any class can do the same.

Question: A notebook has 80 MB. What are likely reasons, and what do you do?
Answer: Large outputs are stored in it: interactive charts with all data, pictures as SVG with many points, or long printed tables. I clear the outputs, sample or aggregate before drawing, use PNG, and save big results as separate files.

Question: Why should you escape text in _repr_html_?
Answer: The text becomes part of a web page. If it holds HTML or a script from a data source, the page may break or run that code in the reader's browser. Escaping shows it as plain text.

## Help, magics and shell commands
The Python in a notebook is run by **IPython**, an improved shell. It adds things that are not Python: quick help, commands that begin with a percent sign, and access to the system shell.

### Get help without leaving the page

- `orders.merge?` in a cell shows the description of a function, and `orders.merge??` its source code, if it is written in Python.
- Shift+Tab inside the brackets of a call shows the same in a small window.
- Tab completes names, columns after a dot, and file names inside quotes.
- `*read*?` after a module, such as `pd.*read*?`, lists names that match.

### Magic commands

A **line magic** starts with `%` and works on its line. A **cell magic** starts with `%%`, must be the very first line of the cell, and works on the whole cell.

| Magic | Does |
|---|---|
| `%timeit f(x)` | runs a statement many times and gives the mean time |
| `%%time` | the time of one run of the cell |
| `%pip install name` | installs into the environment of this kernel |
| `%run script.py` | runs a file and keeps its variables |
| `%whos` | lists variables |
| `%history -n 1-10` | shows earlier code |
| `%load file.py` | puts the content of a file into the cell |
| `%%writefile check.py` | saves the cell as a file |
| `%%capture out` | hides the output and stores it in `out` |
| `%%bash` | runs the cell as a shell script |
| `%env NAME` | shows an environment variable, `%env NAME=x` sets it |
| `%debug` | opens the debugger after an error |
| `%lsmagic` | lists all magics |

A comment above `%%time` is enough to break it: "UsageError: Line magic function `%%time` not found". The two percent signs must be the first characters in the cell.

### Shell commands

A line that starts with `!` goes to the system shell. You can catch its output as a list, and put Python values into it with braces:

```text
files = !ls data/*.csv
len(files)
month = "2026-03"
!head -n 3 data/{month}.csv
```

Each `!` line starts a new shell. So `!cd data` has no effect on the next line. Use `%cd data`, or better, write full paths. Shell lines also make a notebook depend on the system: `!ls` does not exist on Windows. For anything that others will run, prefer Python: `list(Path("data").glob("*.csv"))`.

### Magics are ordinary function calls

When IPython reads `%timeit f(x)`, it turns the line into a normal Python call, `get_ipython().run_line_magic("timeit", "f(x)")`. That is why magics fail in a plain `.py` file with a `SyntaxError`, and why you must remove them when you move code. This small program does the same kind of translation:

```python
import re


def translate(cell):
    if cell.startswith("%%"):
        first, _, body = cell.partition("\n")
        name, _, rest = first[2:].partition(" ")
        return f"run_cell_magic({name!r}, {rest!r}, {body!r})"
    lines = []
    for line in cell.splitlines():
        found = re.fullmatch(r"%(\w+) ?(.*)", line)
        if found:
            line = f"run_line_magic({found[1]!r}, {found[2]!r})"
        elif line.startswith("!"):
            line = f"system({line[1:]!r})"
        lines.append(line)
    return "\n".join(lines)


print(translate("x = 3\n%timeit x * 2\n!ls data"))
print(translate("%%time\ntotal = sum(range(10))"))
```

Output:
```text
x = 3
run_line_magic('timeit', 'x * 2')
system('ls data')
run_cell_magic('time', '', 'total = sum(range(10))')
```

You can write your own magic with `@register_line_magic` from `IPython.core.magic`. In most cases a normal function is better, since everybody understands it.

### await works at the top level

In a script, `await` must stand inside an `async` function. In a notebook you may write `result = await fetch(url)` directly in a cell, because the kernel already has a running event loop. For the same reason `asyncio.run(...)` fails there with "cannot be called from a running event loop".

### Exercise

You want to know which is faster for a list of 10,000 numbers: `sum(x)` or a loop that adds. Write the cells. Why is one run with `%%time` not enough?

### Solution

```text
x = list(range(10_000))

%timeit sum(x)

%%timeit
total = 0
for value in x:
    total += value
```

These are three cells. `%timeit` repeats the statement and reports the mean and the spread. A single run varies because of other programs and because the first run may load things into fast memory. `sum` will be clearly faster, since its loop runs in compiled code.

### Key points

- `?` shows help, `??` shows the source, and Shift+Tab does it in place.
- `%` works on a line, `%%` on a cell and must come first.
- `!` starts a new shell for each line.
- Magics are IPython calls and do not work in `.py` files.
- `await` works directly in a cell, `asyncio.run` does not.

### Questions

Question: What is the difference between %time and %timeit?
Answer: `%time` runs a statement once and reports the time. `%timeit` runs it many times in several rounds and gives a mean with its spread. For short code only the second is reliable. For a step that takes minutes, one run with `%time` is enough.

Question: Why does code with magics fail when you copy it into a script?
Answer: Magics are not Python. IPython translates them into function calls before running the cell. The normal Python interpreter sees a percent sign at the start of a line and reports a syntax error.

Question: You run !cd data in one line and !ls in the next, and see the old folder. Why?
Answer: Each line with an exclamation mark starts its own shell, which ends after the line. The change of folder is lost with it. `%cd` changes the folder of the kernel, though full paths are clearer.

Question: How do you look at the source code of a function in a notebook?
Answer: With two question marks, `function??`. One question mark gives the signature and the description. The source is shown only if the function is written in Python and its file is available.

## Kernels, environments and packages
"I installed the package, and the import still fails." This is the most common question about notebooks. The answer is nearly always that the package went into one Python and the kernel uses another.

### Two different Pythons

Your computer can have many Python environments. The one that runs the Jupyter **server** and the one that runs your **kernel** may be different. The import happens in the kernel. Ask it who it is:

```python
import sys

print(sys.executable)
print(sys.prefix != sys.base_prefix)    # True inside a virtual environment
```

`sys.executable` is the full path of the Python that runs your cells. If that path is not in the folder of your project, you have found the problem.

### Install into the right place

`%pip install pandas` installs into the environment of the running kernel. `!pip install pandas` runs the first `pip` that the shell finds, which may belong to another Python. For conda environments there is `%conda install`.

If the package was already imported, restart the kernel after an upgrade, because the old version is still loaded.

Write down what you install. A cell with `%pip install` in the middle of a notebook runs again for every reader and may bring a newer version. Better: keep a `requirements.txt` or `pyproject.toml` with exact versions next to the notebook, and name it in the first cell.

### One environment per project

There are two good ways to work.

**Jupyter in each project.** Install JupyterLab in the virtual environment of the project and start it there. Server and kernel are the same Python. This is simple and hard to break.

**One Jupyter, many kernels.** Install Jupyter once, and add each project as a kernel. In the environment of the project, run:

```bash
pip install ipykernel
python -m ipykernel install --user --name sales --display-name "Python (sales)"
jupyter kernelspec list
```

"Python (sales)" now appears in the list of kernels. Choose it at the top right of the notebook. The project needs only `ipykernel` and not the whole of JupyterLab.

### What a kernel entry is

The command writes a small file, `kernel.json`, that says how to start the process. You can build and read one yourself:

```python
import json

spec = {
    "argv": ["/work/sales/.venv/bin/python", "-m", "ipykernel_launcher",
             "-f", "{connection_file}"],
    "display_name": "Python (sales)",
    "language": "python",
    "env": {"DATA_DIR": "/work/sales/data"},
}
text = json.dumps(spec, indent=2)
print(json.loads(text)["argv"][0])
print("environment:", json.loads(text)["env"])
```

Output:
```text
/work/sales/.venv/bin/python
environment: {'DATA_DIR': '/work/sales/data'}
```

The first item is the full path of the Python. If you delete or move the project folder, the entry points to nothing, and the kernel "died" at the start. Remove old entries with `jupyter kernelspec uninstall sales`. The part `{connection_file}` is filled in by Jupyter with the ports to use.

There are kernels for R, Julia, SQL, Bash and many other languages. One notebook uses one kernel at a time.

### Same result on another computer

A colleague needs three things: the same packages, the same data and the same order of cells. Pin the versions, say where the data comes from, and run all cells before you share. Show the versions in the last cell, so that the report says what made it:

```text
import sys, pandas, numpy
print(sys.version.split()[0], pandas.__version__, numpy.__version__)
```

### Exercise

`import seaborn` fails with `ModuleNotFoundError`. In the terminal, `pip list` shows seaborn. Give the steps to find and fix the cause.

### Solution

1. In the notebook, run `import sys; sys.executable`. In the terminal, run `which python` (or `where python` on Windows). Different paths confirm the suspicion.
2. Check the name of the kernel at the top right of the notebook. Choose the kernel of the project if it exists.
3. If it does not, install `ipykernel` in the project and register it, or run `%pip install seaborn` in the notebook if this environment is the right one.
4. Restart the kernel and import again.

### Key points

- The import runs in the kernel, so the package must be in the kernel's environment.
- `sys.executable` tells you which Python that is.
- Use `%pip`, not `!pip`, and restart after an upgrade.
- Register a project environment with `ipykernel install`.
- Pin versions in a file, not in the memory of a notebook.

### Questions

Question: You installed a package, but the notebook cannot import it. Why, and how do you check?
Answer: The package is in another environment than the one the kernel uses. I print `sys.executable` in the notebook and compare it with the Python of the terminal. Then I switch the kernel or install with `%pip` in the notebook.

Question: How do you use a virtual environment as a kernel?
Answer: I activate it, install `ipykernel`, and run `python -m ipykernel install --user --name project`. Jupyter then lists it as a kernel. The entry is a small JSON file with the path of that Python.

Question: What is the difference between %pip and !pip?
Answer: `%pip` runs pip with the Python of the kernel, so the package lands where the import looks. `!pip` runs whatever pip the shell finds first, which may be another installation.

Question: A kernel dies right at the start. What are typical causes?
Answer: The path in its `kernel.json` no longer exists, `ipykernel` is missing or broken in that environment, or a file in the folder has the name of a standard module, such as `random.py`, and is loaded in its place. The terminal of the server shows the error message.

## Move code from cells into modules
A notebook is a good place to find out what code should do. It is a poor place to keep it. Functions in cells cannot be imported or tested easily, and they get copied from notebook to notebook until five versions exist.

### When to move

Move a function when you use it a second time, when it is longer than the screen, or when a mistake in it would be costly. What stays in the notebook is the story: load, call, show, explain.

```text
project/
    pyproject.toml
    src/
        shoptools/
            __init__.py
            cleaning.py
    tests/
        test_cleaning.py
    notebooks/
        2026-04-refunds.ipynb
```

Install your own package so that each notebook finds it: `pip install -e .` in the project folder. The option `-e` means **editable**: Python reads the code from your folder, so you need not install again after each change. This is better than changing `sys.path` in each notebook, which breaks as soon as a file moves.

### The function and its test

```python
import pandas as pd


def clean_orders(raw):
    """Return paid orders, one row per id, with the amount in euros."""
    needed = {"id", "cents"}
    missing = needed - set(raw.columns)
    if missing:
        raise ValueError(f"missing columns: {sorted(missing)}")
    paid = raw[raw["cents"] > 0].drop_duplicates("id")
    return paid.assign(euros=paid["cents"] / 100).drop(columns="cents")


def test_removes_doubles_and_unpaid():
    raw = pd.DataFrame({"id": [1, 1, 2], "cents": [250, 250, 0]})
    result = clean_orders(raw)
    assert result["id"].tolist() == [1]
    assert result["euros"].tolist() == [2.5]


test_removes_doubles_and_unpaid()
try:
    clean_orders(pd.DataFrame({"id": [1]}))
except ValueError as error:
    print(error)
```

Output:
```text
missing columns: ['cents']
```

In the project, the function goes to `cleaning.py` and the test to `test_cleaning.py`, where `pytest` finds it. Three changes usually make code from a cell ready to move: take all inputs as arguments and do not read variables of the notebook, return the result and do not print it, and move settings such as file names to the caller.

### See your changes in the notebook

Python loads a module only once per process. When you edit `cleaning.py`, the running kernel still has the old version, and `import` again does nothing. This program shows the effect:

```python
import importlib
import pathlib
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, ".")
file = pathlib.Path("tax.py")
file.write_text("RATE = 19\n")
import tax

file.write_text("RATE = 21\n")
import tax

print("after a second import:", tax.RATE)
importlib.reload(tax)
print("after reload:", tax.RATE)
```

Output:
```text
after a second import: 19
after reload: 21
```

In a notebook, the **autoreload** extension does this for you before each cell:

```text
%load_ext autoreload
%autoreload 2

from shoptools.cleaning import clean_orders
```

Put these lines into the first cell. Autoreload replaces functions and classes in place, but it has limits. Objects that were made from an old class may keep old behavior, and changes to compiled extensions are not seen. When something looks strange, restart the kernel.

### Reading a notebook from code

You can also turn the whole notebook into a script with `jupyter nbconvert --to script report.ipynb`. The result still has the order and the style of cells, so use it as a start for a module and not as the module.

### Exercise

This cell should move into a module. Rewrite it as a function: `df["net"] = df["gross"] / 1.19` and `print(df["net"].sum())`, where `df` comes from an earlier cell.

### Solution

```python
import pandas as pd


def add_net(table, vat_percent=19):
    return table.assign(net=table["gross"] / (1 + vat_percent / 100))


sales = pd.DataFrame({"gross": [119.0, 238.0]})
result = add_net(sales)
print(round(result["net"].sum(), 2), list(sales.columns))
```

Output:
```text
300.0 ['gross']
```

The table is an argument, the rate has a name, the input is not changed, and printing is left to the notebook.

### Key points

- Move code when you use it twice, and keep the story in the notebook.
- Install your project with `pip install -e .` and import it.
- Functions take arguments, return results and do not read notebook variables.
- A module is loaded once; use autoreload or restart after an edit.

### Questions

Question: You fix a function in a .py file, but the notebook shows the old behavior. Why?
Answer: The kernel loaded the module once and keeps it in memory. A second import does nothing. I use the autoreload extension, call `importlib.reload`, or restart the kernel.

Question: Why should functions not stay in notebooks forever?
Answer: They cannot be imported by other code, are hard to test and review, and get copied. In a module they have one home, tests run automatically, and all notebooks use the same version.

Question: What does pip install -e . do for notebook work?
Answer: It makes the project importable from anywhere in this environment while the code stays in the project folder. Edits are visible after a reload or restart, without another installation and without changes to `sys.path`.

Question: What do you change in a cell before you make it a function?
Answer: Every variable it reads becomes an argument, the result is returned, input tables are not changed, and printing and drawing stay outside. Then I write a small test with a table whose answer I know.

## Debug, time and measure memory
An error in a notebook is easier to study than in a script, since all variables are still there. The kernel has tools for finding mistakes, slow lines and memory use.

### Read the error first

The error output, the **traceback**, lists the calls from the outside to the inside. Read the last line first: it names the error and gives the message. Then look for the last arrow that points into your own code. The frames below it are often inside a library.

### Look around after an error

Run `%debug` in a new cell right after the error. You are now at the line that failed, with all its local variables.

| Command | Does |
|---|---|
| `p name` | print a value |
| `u`, `d` | go one call up or down |
| `l` | show the code around the line |
| `n`, `s`, `c` | next line, step into a call, continue |
| `q` | leave the debugger |

`%pdb on` opens this automatically at each error. To stop at a chosen place, write `breakpoint()` in the code. JupyterLab also has a visual debugger, with a bug symbol at the top right, where you click on line numbers to set stops. Leave the debugger with `q`, or the cell keeps running and all others wait.

### A bug from a real notebook

```python
import pandas as pd

orders = pd.DataFrame({"shop": ["a", "b"], "sales": ["10", "7"]})
print(orders["sales"].sum())
print(orders["sales"].dtype != "int64")
fixed = orders.assign(sales=orders["sales"].astype(int))
print(fixed["sales"].sum())
```

Output:
```text
107
True
17
```

There is no error at all, only a wrong number: the values were text, and adding texts joins them. After loading data, look at `orders.dtypes` before you calculate. Many "strange results" in notebooks are wrong types.

### Which line is slow?

`%%time` shows two numbers. **CPU time** is the time the processor worked for you. **Wall time** is what the clock on the wall shows. If wall time is much larger, the cell waited for a file, the network or a database, and faster code will not help.

`%prun f(x)` shows how much time was spent in each function. It is based on the profiler of Python, which you can also use directly:

```python
import cProfile
import io
import pstats


def slow_part(n):
    return sum(i * i for i in range(n))


def report():
    return slow_part(200_000) + len("quick")


profiler = cProfile.Profile()
profiler.runcall(report)
stats = pstats.Stats(profiler, stream=io.StringIO())
calls = {name[2]: row[0] for name, row in stats.stats.items()}
print("report:", calls["report"], "time, inner steps:", calls["<genexpr>"])
```

Output:
```text
report: 1 time, inner steps: 200001
```

The inner expression ran 200,001 times, once per number and once to end. Such a count often says more than the seconds. For times of single lines, install `line_profiler`, load it with `%load_ext line_profiler`, and run `%lprun -f slow_part report()`.

### Memory

`table.memory_usage(deep=True).sum()` gives the bytes of a pandas table. `%whos` shows an overview. The package `memory_profiler` adds `%memit`, which shows the peak use of a statement.

When the message "Kernel died" or "The kernel appears to have died" comes without a traceback, the system has usually ended the process because memory ran out. Load fewer columns, use smaller types such as `category`, read in parts, or work on a sample first. Also restart from time to time: old copies such as `df2` and `df_final` and the results in `Out` add up.

### Exercise

A cell with `pd.read_csv` from a network drive shows CPU time 3 seconds and wall time 95 seconds. Your colleague wants to rewrite the reading in a faster library. What do you suggest?

### Solution

The processor worked only 3 of 95 seconds. The rest was waiting for the network, so a faster parser can save at most 3 seconds. Copy the file to the local disk once, or save a small Parquet file with only the needed columns, and load that in later runs. Measure again with `%%time` afterwards.

### Key points

- Read the last line of a traceback first, then the last frame in your own code.
- `%debug` opens the place of the error with all variables.
- Wall time far above CPU time means waiting.
- `%prun` finds the slow function, `%lprun` the slow line.
- A kernel that dies without an error usually ran out of memory.

### Questions

Question: How do you debug an error in a notebook?
Answer: I read the last line of the traceback and the last frame in my own code. Then I run `%debug` in the next cell and look at the variables at that place, going up with `u` if needed. If the state is confusing, I restart and run from the top first.

Question: %%time shows a CPU time of 2 seconds and a wall time of 60. What does it mean?
Answer: The cell mostly waited, for example for a download, a disk or a database. Faster calculation would not help. I would reduce or cache the loading, or run several requests at the same time.

Question: The kernel dies without an error message. What do you suspect?
Answer: Usually memory: the system stopped the process. I check the size of the tables, load fewer columns or a sample, use smaller types and delete old copies. A crash in a compiled extension is the second possibility, and the server log can show it.

Question: What does %prun tell you that %timeit does not?
Answer: `%timeit` gives the total time of a statement. `%prun` splits it by function, with the number of calls and the time in each, so I see where the time goes. The profiler slows code down, so I use it to find the place and `%timeit` to measure the gain.
