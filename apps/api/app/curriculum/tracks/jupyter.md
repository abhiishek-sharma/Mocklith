---
title: Jupyter notebooks
group: data
summary: Explore data in notebooks and keep them correct, shareable and repeatable.
aliases: Jupyter, JupyterLab, Jupyter Notebook, IPython
---

# Basic

## Cells share one running kernel
A notebook is a list of cells with code, text and results. The code runs in a kernel, a separate process that keeps all variables until you restart it. Cells run in the order you choose, not from top to bottom. That is handy for trying things, and it is also the main source of mistakes. If you run a cell twice, its change happens twice. If you delete a cell, its variables stay in memory. The number in brackets beside a cell shows the order in which cells really ran. When results look strange, restart the kernel and run everything again.

```python
# Cell 1
price = 100

# Cell 2: run it twice and the price is reduced twice
price = price * 0.9

# Safer: the same result however often you run it
base_price = 100
final_price = base_price * 0.9
```

Question: You delete the cell that defines a variable, and the notebook still works. Why is that dangerous?
Answer: The kernel still holds the variable in memory. After a restart, or on a colleague's computer, the variable does not exist and the notebook fails.

## Notebooks that others can read
A notebook mixes code with explanation, so use that. Start with a Markdown cell that says what the question is, where the data comes from and what you found. Put imports and settings in the first code cell. Keep cells short, with one step each, and write a sentence before a chart on what it shows. Remove experiments that led nowhere. Before you share it, use "Restart Kernel and Run All Cells". This proves that the notebook works from top to bottom with no hidden state. The last expression in a cell is shown automatically, and a semicolon at the end of a plotting line hides the extra text.

```markdown
# Why did refunds rise in March?

**Data:** orders export, 1 January to 31 March 2026.

**Answer:** Most of the rise comes from one product with a wrong size chart.
```

Question: What does Restart Kernel and Run All Cells prove that running single cells does not?
Answer: It shows that the notebook works from an empty state in reading order. Running single cells can depend on old variables or on an order that no reader would guess.

# Intermediate

## Magic commands that help
IPython adds commands that are not Python. A line magic starts with `%` and works on one line, and a cell magic starts with `%%`, must be the first line and works on the whole cell. `%timeit` runs a statement many times and reports the average, which is better than timing it once. `%pip install` installs into the environment of the running kernel. This matters: `!pip install` calls whichever pip the shell finds first, so the package may land in another Python and the import still fails. Magics do not work in ordinary Python files, so remove them when you move code out of the notebook.

```text
Cell 1:
%pip install pandas

Cell 2:
%timeit sum(range(1000))

Cell 3:
%%time
total = 0
for n in range(1_000_000):
    total += n
```

Question: You ran !pip install for a package, but import still fails in the notebook. What probably happened?
Answer: The shell's pip belongs to another Python environment than the kernel, so the package was installed in the wrong place. Use %pip install, which targets the kernel's environment, and restart the kernel if needed.

## Moving code into modules
Notebooks are good for exploring and poor for keeping logic. Code in them is hard to import, test and review, so it gets copied from one notebook to the next. When a function has settled, move it to a normal `.py` file, write a test and import it. The notebook then holds the story: load, call, plot, explain. Python loads a module only once, so your edits to the file do not appear in a running kernel. The `autoreload` extension loads changed modules again before each cell. It does not handle every case, for example objects you created before the change, so restart when something looks wrong.

```text
%load_ext autoreload
%autoreload 2

from cleaning import remove_duplicates

orders = remove_duplicates(raw_orders)
```

Question: You fix a function in a .py file, but the notebook still shows the old behavior. Why?
Answer: The kernel loaded the module once and keeps that version in memory. Restart the kernel, or use the autoreload extension so that changed modules are loaded again.

# Advanced

## Running notebooks as jobs
You can run a notebook without opening it. `jupyter nbconvert --execute` starts a new kernel, runs all cells in order and saves the results. The tool papermill also passes in parameters: it adds a cell with your values after the one tagged `parameters`, so one notebook can make a report for each region. A failed cell stops the run with an error code, and the copy that papermill saves shows where it failed. This suits reports. It is a weak base for important pipelines, because tests, reviews, logs and reuse are harder. A good compromise is a thin notebook that calls tested modules. Pin package versions, or last year's notebook may no longer run.

```bash
jupyter nbconvert --to notebook --execute report.ipynb --output report-done.ipynb

papermill report.ipynb out/report-north.ipynb -p region north -p month 2026-03
```

Question: When is a scheduled notebook a reasonable choice, and when should the code be a normal program?
Answer: It suits a report where the charts and text are the result. Logic that other systems depend on should be in modules with tests, and a notebook can call them if needed.

## Notebooks in Git without leaks
A notebook file is JSON that holds code, run numbers and all outputs, including pictures. So running it again without any change in the code gives a large diff, and merge conflicts can break the file. The outputs are also a leak risk: a table preview can hold customer data, and a printed setting can hold a password. Deleting it later does not remove it from the Git history. Clear outputs before each commit, ideally with an automatic hook, and read secrets from environment variables. Tools such as jupytext keep a plain text copy that is easy to review. A shared notebook server runs any code its users type, so never leave one open without a login.

```bash
jupyter nbconvert --clear-output --inplace analysis.ipynb
git add analysis.ipynb
git diff --staged --stat
```

Question: Why should you clear the outputs of a notebook before you commit it?
Answer: Outputs can hold private data or secrets, which then stay in the Git history. They also make diffs large and hard to review, even when the code did not change.
