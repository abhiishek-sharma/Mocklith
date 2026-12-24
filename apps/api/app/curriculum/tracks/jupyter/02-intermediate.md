---
title: Going further
level: intermediate
---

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

### Key points

- The shell's pip belongs to another Python environment than the kernel, so the package was installed in the wrong place.

### Questions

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

### Key points

- The kernel loaded the module once and keeps that version in memory.

### Questions

Question: You fix a function in a .py file, but the notebook still shows the old behavior. Why?
Answer: The kernel loaded the module once and keeps that version in memory. Restart the kernel, or use the autoreload extension so that changed modules are loaded again.
