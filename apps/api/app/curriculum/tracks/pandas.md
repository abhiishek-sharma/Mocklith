---
title: pandas
group: data
summary: Load, clean, join and reshape tables in Python without silent mistakes.
aliases: Python pandas, pandas DataFrame
---

# Basic

## Frames, series and the index
pandas works with tables in Python. A `DataFrame` is a table, and each column is a `Series` with one data type. Every row also has a label, and together the labels form the index. The index is more than a row number: when you add two Series, pandas lines up the values by label and not by position. Labels that appear on only one side give a missing value. This is useful, but it surprises people who expect plain lists. Use `reset_index(drop=True)` when old labels no longer mean anything.

```python
import pandas as pd

jan = pd.Series({"pens": 5, "books": 2})
feb = pd.Series({"books": 3, "maps": 1})

total = jan + feb
# books 5.0, maps NaN, pens NaN

total = jan.add(feb, fill_value=0)
# books 5.0, maps 1.0, pens 5.0
```

Question: You add two Series and some results are missing values, though neither input had any. Why?
Answer: pandas matches values by index label, not by position. A label found in only one Series has nothing to add to, so the result is missing unless you pass a fill value.

## Selecting with loc and iloc
`loc` selects by label and `iloc` selects by position. The two differ in slices: `loc["a":"c"]` includes the last label, while `iloc[0:2]` stops before position 2, as normal Python does. To filter rows, pass a condition to `loc`, and name the columns at the same time. Join conditions with `&` and `|`, and put brackets around each one, because these operators bind more tightly than comparisons. The words `and` and `or` fail here, since a whole column has no single true or false value.

```python
import pandas as pd

df = pd.DataFrame(
    {"city": ["Pune", "Oslo", "Lima"], "temp": [31, 4, 19], "rain": [0, 7, 2]},
    index=["a", "b", "c"],
)
df.loc["a":"b", "city"]  # Pune, Oslo
df.iloc[0:1]["city"]  # Pune
df.loc[(df["temp"] > 10) & (df["rain"] > 0), ["city", "temp"]]  # Lima, 19
```

Question: Why does loc["a":"b"] return two rows while iloc[0:1] returns one?
Answer: loc slices by label and includes the end label. iloc slices by position and stops before the end, like ordinary Python slices.

## Finding and filling missing values
Real files have gaps, which pandas shows as `NaN`, `NaT` or `<NA>`. Count them per column before you do anything else. A missing value is not equal to anything, not even itself, so test with `isna()` and never with `==`. Most sums and means skip missing values quietly, so a mean may rest on far fewer rows than you think. Also, a whole number column with a gap becomes a float column by default. The nullable type `Int64` keeps whole numbers. Filling with 0 is right only if a gap really means zero.

```python
import pandas as pd

df = pd.DataFrame({"name": ["Ana", "Ben", "Cy"], "score": [8, None, 6]})
df["score"].isna().sum()  # 1
df["score"].mean()  # 7.0, from two rows
df["score"].fillna(0).mean()  # about 4.67
df["score"] = df["score"].astype("Int64")
```

Question: A column of scores has gaps. Why is filling them with 0 before taking the mean often wrong?
Answer: It treats an unknown score as a real score of zero, which pulls the mean down. Leave the gaps so they are skipped and report how many there were, unless a gap truly means zero.

# Intermediate

## Groupby with agg and transform
`groupby` splits rows into groups, works on each group and combines the results. `agg` returns one row per group, which is a summary. `transform` returns one value per original row, so you can compare each row with its group, for example as a share of the total. Named aggregation gives clear column names. One trap: rows whose group key is missing are dropped by default, so totals can come out too small. Pass `dropna=False` to keep them as a group of their own.

```python
import pandas as pd

sales = pd.DataFrame({"shop": ["A", "A", "B", None], "amount": [30, 10, 50, 5]})
summary = sales.groupby("shop", dropna=False).agg(
    total=("amount", "sum"), orders=("amount", "size")
)
shop_total = sales.groupby("shop")["amount"].transform("sum")
sales["share"] = sales["amount"] / shop_total
# A rows get 0.75 and 0.25, B gets 1.0, the row with no shop gets NaN
```

Question: When would you use transform and not agg after a groupby?
Answer: Use transform when you need a group value next to every original row, such as each sale's share of its shop's total. agg gives one summary row per group, so it changes the shape of the table.

## Merging tables without surprise rows
`merge` joins two tables on key columns. `how="left"` keeps every row of the left table, while the default, `inner`, keeps only matches. If the key repeats in the right table, each left row is repeated for every match, and sums become too large. State what you expect with `validate`, for example `"many_to_one"`, and pandas raises an error when it is not true. `indicator=True` adds a column that says where each row came from, which makes it easy to find rows without a match. Check that both key columns have the same type too.

```python
import pandas as pd

orders = pd.DataFrame({"customer_id": [1, 1, 3], "total": [20, 35, 15]})
customers = pd.DataFrame({"customer_id": [1, 2], "name": ["Ana", "Ben"]})

merged = orders.merge(
    customers,
    on="customer_id",
    how="left",
    validate="many_to_one",
    indicator=True,
)
unmatched = merged[merged["_merge"] == "left_only"]  # customer 3
```

Question: After a left merge your table has more rows than before, and revenue looks doubled. What is the cause?
Answer: The key is not unique in the right table, so each left row was copied once per match. Remove the duplicates or choose the right key, and use validate so pandas raises an error next time.

## Long and wide tables
In a long table, each row is one observation: one city, one month, one value. In a wide table, months become columns. Long form suits grouping, filtering and most plotting tools, and new months need no new columns. Wide form is easier for people to read. `melt` goes from wide to long and `pivot` goes back. `pivot` raises an error if two rows want the same cell. `pivot_table` combines them instead, using the mean unless you choose another function, so it can hide duplicate rows.

```python
import pandas as pd

wide = pd.DataFrame({"city": ["Pune", "Oslo"], "jan": [31, 1], "feb": [33, 2]})
long = wide.melt(id_vars="city", var_name="month", value_name="temp")
# 4 rows: Pune jan 31, Oslo jan 1, Pune feb 33, Oslo feb 2

back = long.pivot(index="city", columns="month", values="temp")
```

Question: pivot raises an error about duplicate entries, and pivot_table works. Should you just switch?
Answer: Not before you look at the duplicates. pivot_table averages them by default, which can hide a data error. Find out why two rows share a cell, then pick a function such as sum on purpose if combining is right.

# Advanced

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

Question: You process a huge file in chunks. Why can you combine the sums of the chunks but not their medians?
Answer: The total is simply the sum of the partial sums. The median depends on the order of all values together, so the medians of the parts do not tell you the median of the whole.
