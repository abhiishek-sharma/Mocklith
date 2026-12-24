---
title: First notebooks
level: basic
---

## What a notebook is and how to start one
When you explore data, you do not know the next step before you have seen the last result. A normal program starts from the beginning each time, loads the data again, and shows only what you print. A **notebook** works differently. It is a document made of **cells**. You run one cell, look at the table or chart below it, and then write the next. The code, the results and your notes stay together in one file.

**Jupyter** is the open source project behind the most common notebook tools. It began with three languages, Julia, Python and R, and today there are many more. This course uses Python.

### The parts

- The **notebook file** ends in `.ipynb` and holds the cells and their results.
- The **editor** shows the file, usually in your browser.
- The **server** is a program on your computer that opens files and passes messages.
- The **kernel** is a separate Python process that runs your code and remembers all variables.

The important thing is the separation: the page in the browser only shows things. The work happens in the kernel.

### Install and start

```bash
mkdir sales-notes
cd sales-notes
python -m venv .venv
source .venv/bin/activate
pip install jupyterlab pandas matplotlib
jupyter lab
```

The last command starts the server and opens the browser at an address such as `http://localhost:8888/lab`. The address contains a secret **token**, which keeps other users of the machine out. If the browser does not open, copy the full address from the terminal. Keep the terminal open. To stop the server, press Ctrl+C there twice.

There are two official editors. **JupyterLab** has tabs, a file browser, a terminal and extensions. **Jupyter Notebook** (`pip install notebook`, then `jupyter notebook`) shows one document at a time, and since version 7 it is built from the same parts. Code editors such as VS Code can open the same files and start their own kernels, so you can switch at any time.

### Your first cells

Create a notebook with the Python kernel, type this into the first cell, and press Shift+Enter:

```python
prices = [12.5, 8.0, 30.0]
total = sum(prices)
total
```

The value `50.5` appears below, marked with `Out[1]`, although there is no `print`. A cell shows the value of its **last expression**. Assignments show nothing. If the last line is `total = 1`, there is no result, and a value in the middle of a cell is not shown either. Use `print` for these.

In the next cell you can use `total` at once, because the kernel still knows it.

### Notebook, script or shell?

| Task | Good tool |
|---|---|
| Explore data, make charts, try ideas | notebook |
| Report with text, numbers and pictures | notebook |
| Teach or show a method step by step | notebook |
| Program that runs each night | script or package |
| Code that others import | module with tests |
| One quick calculation | Python shell |

Many projects use both. The notebook asks questions, and the stable code moves into modules. Later lessons show how.

### Exercise

Start JupyterLab in a new folder. Create a notebook with one cell that stores three temperatures in a list, and a second cell that shows their mean. Then close the browser tab without stopping the server, open the address again, and run only the second cell. What do you see, and why?

### Solution

The second cell works without running the first one again. Closing the tab only closes the display. The kernel keeps running on the server with all its variables until you shut it down or stop the server. In JupyterLab the list of running kernels is in the panel on the left.

### Key points

- A notebook mixes code, results and text in cells.
- The kernel is a separate process that keeps your variables.
- A cell shows the value of its last expression.
- Closing the tab does not stop the kernel.
- Notebooks suit exploring and reporting, and modules suit code that is reused.

### Questions

Question: What is the difference between the notebook file and the kernel?
Answer: The file stores cells, text and saved results. The kernel is the running process that executes code and holds the variables in memory. When you open a file again after a restart of the server, you see the old results, but the variables do not exist until you run the cells.

Question: Why does a cell show a value without print?
Answer: The value of the last expression in a cell is displayed automatically. Other expressions and assignments are not. For more values in one cell, use `print` or `display`.

Question: When would you not use a notebook?
Answer: For programs that run unattended, for code that other code imports, and for larger applications. There you need tests, reviews and a clear order of execution, which normal files support much better.

Question: What is the token in the address of a Jupyter server?
Answer: It is a secret that proves that you may use the server. Anyone who can reach the server with the token can run any code as you, so it must not be shared or made public.

## Cells, modes and the keyboard
You will run thousands of cells. If you use the mouse for each step, you lose your train of thought. The keyboard is quick to learn, because there are only two modes and about fifteen keys.

### Kinds of cells

- **Code** cells run in the kernel.
- **Markdown** cells hold text with simple marks for headings, lists and tables.
- **Raw** cells are passed on unchanged and are used only for special exports.

### Two modes

In **edit mode** the cursor is inside a cell and you type text. In **command mode** the keys act on whole cells. Press Enter to edit and Esc to go back to command mode. In command mode the cell has a colored bar at the side, but no cursor.

| Key | Mode | Does |
|---|---|---|
| Shift+Enter | both | run the cell and go to the next |
| Ctrl+Enter | both | run the cell and stay |
| Alt+Enter | both | run the cell and insert a new one below |
| A, B | command | new cell above, below |
| D twice | command | delete the cell |
| Z | command | bring back the deleted cell |
| X, C, V | command | cut, copy, paste cells |
| M, Y | command | change to Markdown, to code |
| Up, Down | command | move between cells |
| Shift+M | command | join the selected cells |
| I twice | command | interrupt the running cell |
| 0 twice | command | restart the kernel |
| Ctrl+Shift+Minus | edit | split the cell at the cursor |
| Tab, Shift+Tab | edit | complete a name, show the help |

A common accident: you believe that you are typing in a cell, but you are in command mode. The letters then create, cut or delete cells. Press Esc and use Z to undo.

### The number beside a cell

A code cell shows `[ ]` when it has not run, `[*]` while it runs or waits, and a number such as `[7]` when it is done. The number counts all runs of this kernel. It tells you the true order. If you read `[3]`, `[9]`, `[4]` from top to bottom, the notebook was not run in reading order, and you should be careful with its results.

If a cell stays at `[*]`, it is working or waiting for something: a long calculation, an endless loop, a cell before it, or a call to `input()`. Interrupt it with the stop button. Python then raises `KeyboardInterrupt`, and your variables stay. If that does not help, restart the kernel, which deletes all variables.

### The last results

The kernel stores results. `_` is the last one, and `Out[7]` is the result of run number 7. `In[7]` is its code as text. This is handy when you forgot to give a long calculation a name: `table = _` saves you ten minutes. It also means that a large result stays in memory as long as `Out` holds it.

End the last line with a semicolon to hide its result. This is mostly used for charts, where the text of the last object would appear above the picture:

```python
import matplotlib.pyplot as plt

plt.plot([3, 5, 4, 8])
plt.title("Orders per day");
```

### Good size for a cell

One cell should do one step: load, clean, group, draw. If you must scroll to read it, split it. If three cells are always run together, join them. A cell that takes minutes should do nothing else, so that you need not repeat it when you change a chart.

### Many cells at once

The menu "Run" has "Run All Cells", "Run All Above Selected Cell" and "Restart Kernel and Run All Cells". The first error stops the run, and the cells after it do not run. In JupyterLab, Shift+Up and Shift+Down select several cells, which you can move, copy or run together.

### Exercise

Without the mouse: create three cells below the current one, change the middle one to Markdown, delete the last, and bring it back. Write down the keys.

### Solution

Esc, B, B, B creates three cells and leaves the last one selected. Up, M changes the middle one. Down, D, D deletes the last. Z brings it back. All keys act on cells, so you must be in command mode.

### Key points

- Enter goes into a cell, Esc goes out of it.
- Shift+Enter, A, B, D twice, Z, M and Y cover most of the work.
- The number in brackets shows the real order of the runs.
- `[*]` means running or waiting; interrupt first, restart second.
- One cell holds one step.

### Questions

Question: What does the number in brackets next to a cell tell you?
Answer: It is a counter over all runs in this kernel, so it shows in which order cells were really run. Numbers that are not rising from top to bottom are a warning that the results may depend on a hidden order.

Question: A cell shows a star and nothing happens. What do you do?
Answer: The cell is running or waiting for another cell or for input. I look for an earlier long cell or an `input()` call. Then I interrupt the kernel, which keeps the variables. Only if this fails, I restart it and run the cells again.

Question: What is the difference between interrupting and restarting the kernel?
Answer: Interrupting stops the running code with a KeyboardInterrupt, and all variables stay. Restarting ends the process and starts a new one, so all variables, imports and changed settings are lost.

Question: Why end a plotting line with a semicolon?
Answer: The last expression of a cell is displayed. Plotting functions return objects, whose text would appear above the chart. The semicolon hides this value and leaves the picture.

## The kernel and hidden state
The strength of a notebook is that the kernel remembers everything. This is also its greatest weakness. The variables in memory depend on what you ran and in which order, and not on what you see on the page. This difference is called **hidden state**, and it is the main reason why notebooks give wrong results.

### How it goes wrong

A kernel runs each cell in one shared set of names. The following program does the same with three cells. You can see how the result depends on the order.

```python
cells = {
    "load": "price = 100",
    "discount": "price = price * 0.9",
    "show": "result = round(price, 2)",
}


def run(order):
    names = {}                          # the memory of a fresh kernel
    for cell in order:
        exec(cells[cell], names)
    return names["result"]


print(run(["load", "discount", "show"]))
print(run(["load", "discount", "discount", "show"]))
try:
    run(["discount", "load", "show"])
except NameError as error:
    print("NameError:", error)
```

Output:
```text
90.0
81.0
NameError: name 'price' is not defined
```

The page looks the same in the first two cases, but the numbers differ, because one cell was run twice.

Three habits cause most of the trouble:

- **Running a cell twice** that changes its own input, such as `price = price * 0.9` or `rows.append(...)`.
- **Deleting or changing a cell** whose variable is still in memory. The notebook goes on working today and fails tomorrow.
- **Jumping back and forth**, so that a chart shows old data.

### Write cells that can run twice

Make each cell give the same result however often it runs. Do not overwrite the input, give the result a new name:

```python
import pandas as pd

orders = pd.DataFrame({"price": [100.0, 40.0], "qty": [1, 3]})

for _ in range(2):                      # stands for running the cell twice
    with_total = orders.assign(total=orders["price"] * orders["qty"])
    cheap = with_total[with_total["total"] < 110]
print(orders.columns.tolist())
print(cheap["total"].tolist())
```

Output:
```text
['price', 'qty']
[100.0]
```

`assign` returns a new table and leaves `orders` as it was. If a cell must change something, put the creation and the change into the same cell, so that it always starts from the same point.

### Two languages of "works"

"It works" can mean "it works with what is in my memory now", or "it works from an empty start". Only the second counts for others. Test it with **Restart Kernel and Run All Cells**. Do this before lunch, before you share, and whenever a number surprises you. If this takes too long because of one slow step, save the result of this step to a file and load it when the file exists.

```python
from pathlib import Path

import pandas as pd

cache = Path("clean.csv")
if cache.exists():
    clean = pd.read_csv(cache)
else:
    clean = pd.DataFrame({"day": [1, 2], "sales": [7, 9]})  # slow step
    clean.to_csv(cache, index=False)
print(clean["sales"].sum())
```

Output:
```text
16
```

Delete the file when the step itself changes, or you will look at old data. This is the same kind of trap in another place.

### See what is in memory

`%whos` lists your variables with type and size. `del big_table` removes a name, and `%reset` removes all. If memory stays full after `del`, a saved result such as `Out[5]` may still hold the object. A restart always frees everything.

### Exercise

This notebook has three cells: (1) `import pandas as pd` and `df = pd.read_csv("orders.csv")`, (2) `df = df[df.amount > 0]`, (3) `df["amount"] = df["amount"] / 100`. A colleague gets amounts that are 100 times too small. What happened, and how do you rewrite it?

### Solution

Cell 3 was run twice, so the amounts were divided by 100 two times. Give each step its own name, or make one cell of it:

```python
import pandas as pd

raw = pd.DataFrame({"amount_cents": [1250, -300, 800]})
paid = raw[raw["amount_cents"] > 0]
orders = paid.assign(amount=paid["amount_cents"] / 100)
print(orders["amount"].tolist())
```

Output:
```text
[12.5, 8.0]
```

The names of the columns now carry the unit as well. A second run gives the same numbers, because `raw` never changes.

### Key points

- The kernel remembers what you ran, not what the page shows.
- Write cells that give the same result when they run twice.
- Use new names, not `x = change(x)` across cells.
- Restart and run all before you trust or share a result.
- Store slow steps in a file, and remember that this file can be old.

### Questions

Question: What is hidden state in a notebook?
Answer: Variables in the kernel that do not follow from reading the page from top to bottom. They come from deleted cells, from cells run twice or in another order. Results then cannot be repeated by others, or by you after a restart.

Question: How do you make sure that a notebook gives the same result tomorrow?
Answer: I restart the kernel and run all cells from the top. The cells do not overwrite their inputs, random numbers have a seed, the package versions are written down, and the input data has a fixed version or date.

Question: You delete a cell that defines a function, and everything still works. Why is this a problem?
Answer: The function is still in the memory of the kernel. After a restart it does not exist, and all cells that use it fail. The mistake shows up late, often on another person's computer.

Question: How do you handle a cell that takes 20 minutes?
Answer: I put it alone in a cell and store its result in a file. A check loads the file if it exists. I note which inputs and code made the file, and delete it when they change.

## Write notebooks that others can read
A notebook that only its author understands is a diary. A few habits turn it into a document that a colleague, your manager or you in half a year can read.

### Markdown in short

Change a cell to Markdown with M, write the text, and run it to see the result. The most useful marks:

| You type | You get |
|---|---|
| `# Title`, `## Part` | headings |
| `**important**` | bold text |
| the word between two backticks | code in a line |
| `- item` or `1. item` | lists |
| `[text](https://example.com)` | a link |
| `$\bar{x} = \frac{1}{n}\sum x_i$` | a formula |
| `![Map](map.png)` | a picture from a file |

A formula between single dollar signs stands in the line, and between double ones on a line of its own. JupyterLab builds a table of contents from your headings, so use them.

### A structure that works

```markdown
# Why did refunds rise in March?

**Answer:** Two thirds of the rise come from one shoe model whose size
chart was wrong from 3 to 19 March.

**Data:** export of all orders, 1 January to 31 March 2026, made on 2 April.

**Limits:** refunds by phone are missing (about 4 percent).
```

1. **Question and answer first.** Most readers stop here, and that is fine.
2. **Setup**: one code cell with all imports, and one with all settings, such as dates and paths.
3. **Load and check**: read the data, show its size and test your assumptions.
4. **Steps**: each with a heading, one sentence on why, the code, the result, and one sentence on what it shows.
5. **Conclusion and open questions.**

Say what the reader should see: not "Chart of refunds" but "Refunds rose only for shoes". If you cannot write such a sentence, the chart may not be needed.

### Settings in one place

```python
from datetime import date

START = date(2026, 1, 1)
END = date(2026, 3, 31)
MIN_ORDERS = 20

days = (END - START).days + 1
print(f"{days} days, categories with at least {MIN_ORDERS} orders")
```

Output:
```text
90 days, categories with at least 20 orders
```

Next month you change these lines and nothing else. A number such as 20 in the middle of a cell will be forgotten.

### Check your assumptions in code

A sentence such as "each order appears once" may be wrong next month. Turn it into a test that stops the notebook:

```python
import pandas as pd

orders = pd.DataFrame({"id": [1, 2, 2], "amount": [10.0, 5.0, 5.0]})
problems = []
if orders["id"].duplicated().any():
    problems.append(f"{orders['id'].duplicated().sum()} double order ids")
if (orders["amount"] <= 0).any():
    problems.append("amounts at or below zero")
print(problems or "all checks passed")
```

Output:
```text
['1 double order ids']
```

In a real notebook, end this cell with `assert not problems, problems`, so that later cells do not run on bad data.

### Clean up before you share

- Remove dead ends. If one is worth knowing, describe it in a sentence.
- Hide long outputs. Show ten rows, not ten thousand.
- Give charts a title, names for the axes and units.
- Remove secrets and private data, from the code and from the outputs.
- Restart and run all, so the numbers are in order and the results fit the code.
- Use a file name that says something: `2026-04-refunds-march.ipynb`, not `Untitled7.ipynb`.

One notebook should answer one question. If yours has 80 cells, split it, or move code into a module.

### Exercise

Improve this text above a chart: "Here I plot the data." The chart shows the number of support calls per weekday. Monday has 420, and the other days have between 180 and 210.

### Solution

For example: "**Mondays bring twice as many calls as other days.** The bars show calls per weekday from January to March 2026 (total: 1,590). Most Monday calls are about orders from the weekend, see the next section." The first sentence gives the message, the second says what is drawn and from when, and the third leads on.

### Key points

- Start with the question, the answer, the data and the limits.
- Imports and settings go into the first code cells.
- Write what a chart shows, not that there is a chart.
- Turn assumptions into checks that stop the notebook.
- Clean up, then restart and run all before you share.

### Questions

Question: What belongs at the top of a notebook that you share?
Answer: The question, the short answer, where the data comes from and of which date, and known limits. After that come one cell with imports and one with settings. A reader then knows in a minute whether to go on.

Question: Why put all settings into one cell?
Answer: Changing the period or a limit then needs one edit, and nobody forgets a number hidden further down. It also prepares the notebook for automatic runs, where a tool replaces this cell's values.

Question: How do you protect a notebook against bad input data?
Answer: I add a cell with checks after loading: number of rows, double keys, missing values, value ranges and dates. If a check fails, an assert stops the run, so no chart is made from wrong data.

Question: When is a notebook too long?
Answer: When it answers more than one question, or when readers must scroll past helper code to find results. I then split it by question and move functions into a module.
