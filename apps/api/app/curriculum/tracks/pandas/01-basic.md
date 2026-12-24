---
title: The basics
level: basic
---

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

### Key points

- pandas matches values by index label, not by position.

### Questions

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

### Key points

- loc slices by label and includes the end label.

### Questions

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

### Key points

- It treats an unknown score as a real score of zero, which pulls the mean down.

### Questions

Question: A column of scores has gaps. Why is filling them with 0 before taking the mean often wrong?
Answer: It treats an unknown score as a real score of zero, which pulls the mean down. Leave the gaps so they are skipped and report how many there were, unless a gap truly means zero.
