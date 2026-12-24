---
title: In depth
level: advanced
---

## Vectorized work instead of row loops
Operations on whole columns run in compiled code over arrays. `apply` with `axis=1` and `iterrows` call Python once per row and build a Series each time, so they can be tens or hundreds of times slower on large tables. Write arithmetic on columns directly, use `Series.where`, `numpy.where` or `numpy.select` for conditions, and use the `.str` and `.dt` helpers for text and dates. A lookup is a `map` or a merge, not a loop. Measure first, though. On a few thousand rows the clear version may be good enough.

```python
import numpy as np
import pandas as pd

df = pd.DataFrame({"price": [100.0, 40.0], "qty": [1, 10], "vip": [True, False]})

# Slow: one Python call per row
df["cost"] = df.apply(lambda r: r["price"] * r["qty"] * (0.9 if r["vip"] else 1), axis=1)

# Fast: whole columns
df["cost"] = df["price"] * df["qty"] * np.where(df["vip"], 0.9, 1.0)
```

### Key points

- The column expression loops over arrays in compiled code.

### Questions

Question: Why is a column expression so much faster than apply with axis=1?
Answer: The column expression loops over arrays in compiled code. apply with axis=1 builds a Series for every row and calls a Python function on it, so Python's overhead is paid once per row.

## Copy on write and chained assignment
In older versions, a selection could be a view of the original table or a copy, and it was hard to know which. Writing `df[df["x"] > 1]["y"] = 0` might change nothing and only print a warning. From pandas 3, copy on write is the rule: any selection behaves like a copy, and the real copying waits until you change something. So changing a subset never changes the original, and chained assignment never works. The safe habit is the same in every version: change a table in one step with `loc`. Code that relied on editing a view must be rewritten.

```python
import pandas as pd

df = pd.DataFrame({"x": [1, 2, 3], "y": [10, 20, 30]})

# Wrong: changes a temporary object
# df[df["x"] > 1]["y"] = 0

# Right: one step on the original
df.loc[df["x"] > 1, "y"] = 0
# y is now 10, 0, 0
```

### Key points

- The first selection returns an object that behaves like a separate copy, and the assignment changes only that temporary object.

### Questions

Question: Under copy on write, why does chained assignment never change the original table?
Answer: The first selection returns an object that behaves like a separate copy, and the assignment changes only that temporary object. Using loc with the rows and column together writes to the original in one step.

## Tables that strain memory
pandas keeps the whole table in memory, and many operations need extra room for the result. Check `memory_usage(deep=True)`. Then read only the columns you need, choose smaller number types and turn text with few distinct values into `category`. A columnar file such as Parquet keeps types and lets you load chosen columns, while CSV must be parsed as text each time. If the data still does not fit, read it in chunks and combine partial results, or move the work to a database or an engine that works outside memory. Not every result can be combined from chunks: sums can, medians cannot.

```python
import pandas as pd

totals = None
chunks = pd.read_csv(
    "sales.csv",
    usecols=["shop", "amount"],
    dtype={"shop": "category", "amount": "float32"},
    chunksize=500_000,
)
for chunk in chunks:
    part = chunk.groupby("shop", observed=True)["amount"].sum()
    part.index = part.index.astype(str)
    totals = part if totals is None else totals.add(part, fill_value=0)
```

### Key points

- The total is simply the sum of the partial sums.

### Questions

Question: You process a huge file in chunks. Why can you combine the sums of the chunks but not their medians?
Answer: The total is simply the sum of the partial sums. The median depends on the order of all values together, so the medians of the parts do not tell you the median of the whole.
