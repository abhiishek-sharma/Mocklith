---
title: The index, levels and reports
level: intermediate
---

## How the index lines up your data
You add two columns and get missing values, although neither had a gap. The reason is the most special idea in pandas: it matches data by **label**, not by position. If you know this rule, many strange results become clear.

### Alignment

```python
import pandas as pd

jan = pd.Series({"pens": 5, "books": 2})
feb = pd.Series({"books": 3, "maps": 1})
print(jan + feb)
print(jan.add(feb, fill_value=0))
print((jan.reset_index(drop=True) + feb.reset_index(drop=True)).tolist())
```

Output:
```text
books    5.0
maps     NaN
pens     NaN
dtype: float64
books    5.0
maps     1.0
pens     5.0
dtype: float64
[8, 3]
```

pandas takes all labels of both sides, puts equal ones together and calculates. A label that is on one side only has no partner, so the result is a gap. `add` with `fill_value=0` treats the missing side as zero. The third line drops the labels, so it adds by position, and pens are added to books. That is wrong here, and no error tells you so.

The same happens when you assign a column. `df["new"] = series` puts each value at the row with the same label. If you want the order of the values and not the labels, assign an array: `df["new"] = series.to_numpy()`.

### A typical surprise

```python
import pandas as pd

people = pd.DataFrame({"name": ["Ana", "Ben", "Cyd"], "age": [40, 25, 31]})
adults = people[people["age"] > 30].copy()
adults["rank"] = pd.Series([1, 2])
print(adults)
adults["rank"] = [1, 2]
print(adults["rank"].tolist())
```

Output:
```text
  name  age  rank
0  Ana   40   1.0
2  Cyd   31   NaN
[1, 2]
```

After the filter, the labels are 0 and 2. The new Series has the labels 0 and 1. Only label 0 matches, so Cyd gets a gap. A plain list has no labels, so it goes in by position.

### Set and reset

- `set_index("sku")` turns a column into the labels. Then `df.loc["a17"]` finds a row directly, and tables with the same key line up.
- `reset_index()` turns the labels back into a column. `reset_index(drop=True)` throws them away.
- `reindex(labels)` gives you exactly these labels in this order, with gaps for unknown ones. It is the way to add missing days or missing categories.

```python
import pandas as pd

stock = pd.DataFrame({"sku": ["b2", "a1"], "left": [4, 9]}).set_index("sku")
print(stock.loc["a1", "left"])
print(stock.reindex(["a1", "b2", "c3"], fill_value=0))
print(stock.index.is_unique, stock.index.is_monotonic_increasing)
```

Output:
```text
9
     left
sku
a1      9
b2      4
c3      0
True False
```

### What an index is good for

An index can find a label quickly. On a unique index, pandas builds a hash table at the first lookup, so later lookups do not scan the rows. On a sorted index it can use a search by halves, also for slices. On an index that is neither unique nor sorted, a lookup has to scan everything, and a slice by label raises an error if the label is not unique.

Labels may repeat, and that is another source of surprise: `df.loc["a1"]` then gives a table and not one row, and adding two columns with repeated labels can fail or multiply rows.

### Do you need an index at all?

Opinions differ. A practical rule: keep keys as normal columns while you clean, filter and merge. Set an index when it helps: a time index for `resample` and `rolling("7D")`, a key for many lookups, or row names for a final report. In a long chain, `as_index=False` and `reset_index()` keep the table simple.

### Exercise

`prices = pd.Series({"tea": 2, "ink": 5})` and `amounts = pd.Series({"ink": 3, "tea": 10, "pad": 1})`. Compute the total cost. Then find the products without a price.

### Solution

```python
import pandas as pd

prices = pd.Series({"tea": 2, "ink": 5})
amounts = pd.Series({"ink": 3, "tea": 10, "pad": 1})
cost = prices * amounts
print(cost.to_dict(), cost.sum())
print("no price:", amounts.index.difference(prices.index).tolist())
```

Output:
```text
{'ink': 15.0, 'pad': nan, 'tea': 20.0} 35.0
no price: ['pad']
```

The different order does no harm, because labels are matched. But `sum` skips the gap of `pad`, so the total looks complete and is not. The check for missing prices belongs to the calculation.

### Key points

- Calculations between Series and assignments match by label, not by position.
- A label on one side only gives a gap. Use `fill_value` if zero is meant.
- After filtering, the old labels remain. Reset them or assign lists or arrays when position counts.
- `reindex` gives exactly the labels you ask for.
- A unique or sorted index makes lookups fast.

### Questions

Question: You add two Series and some results are missing, though neither input had gaps. Why?
Answer: pandas matches by index label. Labels that exist in only one Series have no partner, so the result is missing. I use `add` with `fill_value=0`, or reindex both to the same labels.

Question: You assign a Series as a new column and get NaN in most rows. What happened?
Answer: The labels of the Series do not match the labels of the table, often because one of them was filtered or sorted and reset. I assign the plain array with `to_numpy()` if the order is right, or repair the index.

Question: What is the difference between reset_index and reindex?
Answer: `reset_index` replaces the labels by 0, 1, 2 and moves the old ones into a column or drops them. `reindex` selects rows by a given list of labels and creates gaps for labels that do not exist.

Question: Does setting an index make filtering faster?
Answer: It makes lookups by label faster, since a unique index uses a hash table and a sorted one a binary search. A filter with a mask on another column still scans all rows. For a single filter, sorting or indexing first costs more than it saves.

## Work with a MultiIndex
Group by two keys, and the result has row labels with two parts: shop and month. This is a **MultiIndex**. Many people convert it back at once, and that is often right. But it helps to understand it, because groupby, pivot and concat all produce it.

### What it looks like

```python
import pandas as pd

sales = pd.DataFrame({
    "shop": ["a", "a", "a", "b", "b"],
    "month": ["jan", "jan", "feb", "jan", "feb"],
    "sum": [10, 5, 7, 20, 9],
})
total = sales.groupby(["shop", "month"], sort=False)["sum"].sum()
print(total)
print(total.index.tolist())
print(total.index.names)
```

Output:
```text
shop  month
a     jan      15
      feb       7
b     jan      20
      feb       9
Name: sum, dtype: int64
[('a', 'jan'), ('a', 'feb'), ('b', 'jan'), ('b', 'feb')]
['shop', 'month']
```

You can also build one yourself: `df.set_index(["shop", "month"])` uses two columns, and `pd.MultiIndex.from_product` makes every combination of the given lists. The second is useful for a report that must show all pairs: `reindex` with it adds the missing ones as gaps or zeros.

Each label is a tuple. When printing, pandas leaves out repeated outer labels, so the empty places do not mean missing values.

### Select

```python
import pandas as pd

index = pd.MultiIndex.from_product(
    [["a", "b"], ["jan", "feb"]], names=["shop", "month"]
)
total = pd.DataFrame({"sum": [15, 7, 20, 9]}, index=index)
print(total.loc["a"])
print(total.loc[("b", "jan"), "sum"])
print(total.xs("feb", level="month"))
print(total.query("month == 'jan' and sum > 15"))
```

Output:
```text
       sum
month
jan     15
feb      7
20
      sum
shop
a       7
b       9
            sum
shop month
b    jan     20
```

- `loc["a"]` selects by the outer level and drops it from the result.
- `loc[("b", "jan"), "sum"]` needs the tuple in round brackets. Without them, pandas reads `"jan"` as a column.
- `xs` selects by any level, also an inner one.
- `query` can use the names of the levels like columns, which is often the most readable way.

For slices over levels, sort first with `sort_index()`. On unsorted levels, slices fail with an `UnsortedIndexError`.

### Calculate by level

`total.groupby(level="shop").sum()` groups by a level. With `transform` you get shares: `total / total.groupby(level="shop").transform("sum")`. Everything lines up, because the labels are the same.

### Change the shape

```python
import pandas as pd

index = pd.MultiIndex.from_product(
    [["a", "b"], ["jan", "feb"]], names=["shop", "month"]
)
total = pd.Series([15, 7, 20, 9], index=index, name="sum")
print(total.unstack("month")[["jan", "feb"]])
share = total / total.groupby(level="shop").transform("sum")
print(share.round(2).unstack("shop"))
print(total.reset_index().head(2))
```

Output:
```text
month  jan  feb
shop
a       15    7
b       20    9
shop      a     b
month
feb    0.32  0.31
jan    0.68  0.69
  shop month  sum
0    a   jan   15
1    a   feb    7
```

If a pair does not occur, `unstack` leaves a gap in the wide table, and `unstack(fill_value=0)` writes a zero there. `unstack` moves a level from the rows to the columns, `stack` moves it back, `swaplevel` changes the order of levels, and `reset_index` turns all levels into normal columns.

### Levels in the columns

If you pass several functions for several columns to `agg`, the **columns** get two levels.

```python
import pandas as pd

sales = pd.DataFrame({"shop": ["a", "a", "b"], "qty": [1, 2, 3], "sum": [5, 7, 9]})
wide = sales.groupby("shop").agg({"qty": ["sum", "max"], "sum": ["mean"]})
print(wide.columns.tolist())
wide.columns = ["_".join(parts) for parts in wide.columns]
print(wide)
```

Output:
```text
[('qty', 'sum'), ('qty', 'max'), ('sum', 'mean')]
      qty_sum  qty_max  sum_mean
shop
a           3        2       6.0
b           3        3       9.0
```

Joining the parts gives simple names again. With named aggregation from the lesson about groupby you avoid the problem from the start.

### When to keep it

Keep the levels if you go on calculating with two or more keys, if you want to `unstack`, or for a report with nested rows. Reset them before you merge, export to CSV or pass the table to somebody else. Most tools outside pandas know only one row of headers and no row labels.

### Exercise

From the Series `total` above, get the months in which shop b sold more than shop a.

### Solution

```python
import pandas as pd

index = pd.MultiIndex.from_product(
    [["a", "b"], ["jan", "feb"]], names=["shop", "month"]
)
total = pd.Series([15, 7, 20, 9], index=index)
difference = total.xs("b") - total.xs("a")
print(difference[difference > 0])
```

Output:
```text
month
jan    5
feb    2
dtype: int64
```

Both parts have the months as labels, so the subtraction matches month with month without any merge.

### Key points

- A MultiIndex has labels with several parts. Printed gaps in the outer level are only repeated labels.
- Select with `loc` and a tuple, with `xs` by level, or with `query`.
- `unstack` and `stack` move levels between rows and columns.
- Flatten column levels by joining the names, or avoid them with named aggregation.
- Use `reset_index()` before merging or exporting.

### Questions

Question: What is a MultiIndex, and where does it come from?
Answer: It is an index whose labels have several levels, such as shop and month. It appears after grouping by several keys, after `pivot_table` with several rows, and after `concat` with keys.

Question: How do you select all rows for one value of the inner level?
Answer: With `df.xs("feb", level="month")`, or with `query("month == 'feb'")`. `loc` with one label only addresses the outer level.

Question: After agg with several functions, the column names are tuples. How do you repair this?
Answer: I join the parts, for example `df.columns = ["_".join(c) for c in df.columns]`. It is better to use named aggregation, which gives simple names directly.

Question: When do you call reset_index on a grouped result?
Answer: Before I merge it with other tables, write it to a file or hand it to a tool that expects ordinary columns. While I still calculate by the same keys, I keep the index, since results line up on their own.

## Charts and tables for readers
Your analysis is finished when somebody else understands it. pandas can draw quick charts, format tables and write files. The aim is not beauty. It is that the reader sees the one thing that matters, with numbers that are correct and have a unit.

### Quick charts

`df.plot` draws with matplotlib, which you install separately. The function returns an axis object, and you can add titles and labels to it.

```python
import matplotlib.pyplot as plt
import pandas as pd

daily = pd.read_csv("daily.csv", parse_dates=["day"], index_col="day")
axis = daily["sum"].rolling(7).mean().plot(figsize=(8, 3))
axis.set_title("Sales, mean of the last 7 days")
axis.set_ylabel("sales in EUR")
plt.tight_layout()
plt.savefig("sales.png", dpi=150)
```

| Question | Chart | Code |
|---|---|---|
| How does it change over time? | line | `s.plot()` |
| Which group is larger? | bars, sorted | `s.sort_values().plot.barh()` |
| How are the values spread? | histogram | `s.plot.hist(bins=30)` |
| How do two numbers relate? | points | `df.plot.scatter(x="age", y="sum")` |
| How do groups differ in spread? | box | `df.boxplot("sum", by="shop")` |

Three rules keep charts honest. Bars start at zero, or the difference looks larger than it is. Categories are sorted by value, unless they have an order of their own. And one chart answers one question.

In a script on a server there is no screen. Choose the file mode with `matplotlib.use("Agg")` before you import `pyplot`, and close figures with `plt.close()` in a loop, or memory fills up.

### Tables with formatted numbers

Rounding changes the numbers. Formatting changes only what the reader sees. Keep full numbers in your table and format at the very end.

```python
import pandas as pd

report = pd.DataFrame(
    {"revenue": [1234567.891, 98765.4], "share": [0.9259, 0.0741]},
    index=["Pune", "Oslo"],
)
print(report.to_string(formatters={
    "revenue": "{:,.0f}".format,
    "share": "{:.1%}".format,
}))
print(report.round(2).to_dict("records")[1])
```

Output:
```text
       revenue share
Pune 1,234,568 92.6%
Oslo    98,765  7.4%
{'revenue': 98765.4, 'share': 0.07}
```

`{:,.0f}` writes no decimals and a comma between thousands. `{:.1%}` multiplies by 100 and adds the sign. In notebooks and for HTML mails, `df.style.format({"share": "{:.1%}"})` does the same and can color cells, for example with `background_gradient()`.

### Excel with several sheets

People in other teams want Excel. The `ExcelWriter` puts several tables into one file. It needs the package `openpyxl` or `xlsxwriter`.

```python
import pandas as pd

with pd.ExcelWriter("report.xlsx") as writer:
    summary.to_excel(writer, sheet_name="Summary", index=False)
    details.to_excel(writer, sheet_name="Details", index=False)
```

Excel allows about one million rows in a sheet. It has no time zones, so convert dates to local time without a zone first. Text that starts with `=` can be read as a formula. If the data comes from strangers, put a sign such as a single quote in front of such texts, or a cell could run a formula on the reader's computer.

### Say where the numbers come from

A table without context leads to wrong decisions. Put these next to it:

- the period, and whether the last day is complete
- the unit, and whether tax is included
- how many rows were left out, and why
- the source and the time of the calculation

### Add a total row

```python
import pandas as pd

report = pd.DataFrame({"shop": ["a", "b"], "orders": [3, 1], "sum": [60.0, 40.0]})
total = pd.DataFrame({
    "shop": ["total"],
    "orders": [report["orders"].sum()],
    "sum": [report["sum"].sum()],
})
full = pd.concat([report, total], ignore_index=True)
full["per_order"] = full["sum"] / full["orders"]
print(full)
```

Output:
```text
    shop  orders    sum  per_order
0      a       3   60.0       20.0
1      b       1   40.0       40.0
2  total       4  100.0       25.0
```

The average of the total row is computed from the totals: 100 divided by 4. The mean of the two averages would be 30 and wrong. Add the total only to the finished report. A total row inside a working table is counted twice by the next `sum`.

### Exercise

Print this table so that `growth` appears as a percentage with a sign and one decimal, sorted from high to low: `{"shop": ["a", "b", "c"], "growth": [0.031, -0.12, 0.2]}`.

### Solution

```python
import pandas as pd

growth = pd.DataFrame({"shop": ["a", "b", "c"], "growth": [0.031, -0.12, 0.2]})
ordered = growth.sort_values("growth", ascending=False)
print(ordered.to_string(index=False, formatters={"growth": "{:+.1%}".format}))
```

Output:
```text
shop growth
   c +20.0%
   a  +3.1%
   b -12.0%
```

Sort before you format. As text, the values would be in the order of their characters.

### Key points

- Choose the chart by the question, start bars at zero and sort them.
- Format at the end and keep full numbers in the working table.
- Name period, unit, source and left-out rows next to every table.
- Compute averages in a total row from the totals.
- Be careful with cells that start with `=` when you export data from strangers.

### Questions

Question: What is the difference between rounding a column and formatting it?
Answer: Rounding changes the stored values, so later sums can be slightly off. Formatting only changes how they are shown. I keep the full values and format in the last step.

Question: Which chart do you choose to compare sales of 12 shops?
Answer: Horizontal bars, sorted by value and starting at zero, because length is easy to compare and the names have space. A pie with 12 parts is hard to read. For changes over time I would use lines.

Question: How do you create an Excel file with two sheets from pandas?
Answer: With `pd.ExcelWriter` as a context manager and one `to_excel` call per sheet with different `sheet_name`. The engine package, such as openpyxl, must be installed.

Question: The average in the total row does not match the reader's calculation. What went wrong?
Answer: Probably the averages of the groups were averaged. The right value divides the total sum by the total count, because groups have different sizes.
