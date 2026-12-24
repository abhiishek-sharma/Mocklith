---
title: Change and clean a table
level: basic
---

## Add, change and drop columns
Raw data rarely has the columns that you need. You compute a total, sort customers into groups, rename ugly headers and drop what is not needed. This lesson shows the safe ways, and the one mistake that everybody makes once.

### New columns

Assigning to a name creates the column or replaces it. `assign` does the same but returns a **new** table, so you can chain steps.

```python
import pandas as pd

orders = pd.DataFrame({"qty": [1, 12, 5], "price": [30.0, 2.5, 8.0]})
orders["total"] = orders["qty"] * orders["price"]
result = orders.assign(
    tax=lambda d: d["total"] * 0.2,
    gross=pd.col("total") * 1.2,
)
print(result)
print(list(orders.columns))
```

Output:
```text
   qty  price  total  tax  gross
0    1   30.0   30.0  6.0   36.0
1   12    2.5   30.0  6.0   36.0
2    5    8.0   40.0  8.0   48.0
['qty', 'price', 'total']
```

The `lambda` receives the table at that point of the chain, so it can use columns that were created one step before. `pd.col("total")`, new in pandas 3, is a shorter way to say the same. `orders` itself did not change.

### Values that depend on a condition

For two cases use `numpy.where`. For several, use `numpy.select`: the first condition that is true wins. To cut numbers into ranges, use `pd.cut`.

```python
import numpy as np
import pandas as pd

orders = pd.DataFrame({"total": [30.0, 5.0, 120.0], "vip": [False, True, False]})
orders["shipping"] = np.where(orders["total"] >= 50, 0, 4)
orders["level"] = np.select(
    [orders["vip"], orders["total"] >= 100], ["vip", "large"], default="normal"
)
orders["range"] = pd.cut(
    orders["total"], bins=[0, 10, 50, np.inf], labels=["small", "middle", "big"]
)
print(orders)
```

Output:
```text
   total    vip  shipping   level   range
0   30.0  False         4  normal  middle
1    5.0   True         4     vip   small
2  120.0  False         0   large     big
```

The bins of `cut` exclude the left edge and include the right one, so 10 is "small". With `right=False` it is the other way round. A value outside of all bins becomes a gap. `pd.qcut` makes groups with the same number of rows, such as four quarters.

### Change some cells

To change cells, name rows and column in **one** `loc`:

```python
import pandas as pd

stock = pd.DataFrame({"item": ["pen", "ink", "pad"], "left": [5, -2, 0]})
stock.loc[stock["left"] < 0, "left"] = 0
stock["left"] = stock["left"].mask(stock["left"] == 0, 1)
stock["item"] = stock["item"].replace({"pad": "notepad"})
print(stock)
```

Output:
```text
      item  left
0      pen     5
1      ink     1
2  notepad     1
```

The common mistake is `stock[stock["left"] < 0]["left"] = 0`. The first pair of brackets builds a new table, the second changes that new table, and then it is thrown away. The original stays as it was. This is **chained assignment**. Since pandas 3 it never works, and you get a `ChainedAssignmentError` warning. In older versions it worked sometimes, which was worse.

`where(condition, other)` keeps values where the condition is true and replaces the rest. `mask` does the opposite.

### Rename, reorder, drop

| Task | Code |
|---|---|
| Rename some | `df.rename(columns={"qty": "quantity"})` |
| Clean all names | `df.columns = df.columns.str.strip().str.lower()` |
| Drop columns | `df.drop(columns=["note"])` |
| Keep some, in this order | `df[["date", "shop", "total"]]` |
| Insert at a position | `df.insert(0, "id", range(len(df)))` |
| Drop rows by label | `df.drop(index=[3, 7])` |

All of these except `insert` and the assignment to `df.columns` return a new table. If you write `df.drop(columns=["note"])` alone on a line, nothing happens to `df`. Assign the result. Older code uses `inplace=True` for this. Do not learn it: it breaks chains, rarely saves memory, and most methods show a deprecation warning for it since pandas 3.1.

### Types must fit

A column has one type. If you write 1.5 into an `int64` column, or text into a number column, pandas 3 raises a `TypeError`. That is good, because older versions changed the type of the whole column silently. Convert the column first with `astype(float)` if you mean it.

### Exercise

From `{"name": ["Ana", "Ben", "Cyd"], "points": [48, 75, 91]}`, add a column `grade` with "fail" below 50, "pass" below 90 and "top" from 90 on. Then raise the points of Ana by 5 with one `loc`, and print the table.

### Solution

```python
import pandas as pd

scores = pd.DataFrame({"name": ["Ana", "Ben", "Cyd"], "points": [48, 75, 91]})
scores["grade"] = pd.cut(
    scores["points"], [0, 50, 90, 101], right=False, labels=["fail", "pass", "top"]
)
scores.loc[scores["name"] == "Ana", "points"] += 5
print(scores)
```

Output:
```text
  name  points grade
0  Ana      53  fail
1  Ben      75  pass
2  Cyd      91   top
```

Ana now has 53 points and still the grade "fail". A computed column does not update itself, unlike a formula in a spreadsheet. Change the points first, and compute the grade afterwards.

### Key points

- `df["new"] = ...` changes the table, `assign` returns a new one.
- Use `np.where`, `np.select` and `pd.cut` for conditions, not loops.
- Change cells with one `loc[rows, column]`, never with two pairs of brackets.
- Most methods return a new table, so assign the result.
- Computed columns do not update when their source changes.

### Questions

Question: Why does `df[df["x"] > 1]["y"] = 0` not change df?
Answer: The first selection creates a new object that behaves like a copy, and the assignment changes only that. It is called chained assignment. I write `df.loc[df["x"] > 1, "y"] = 0`, which works on the original in one step.

Question: How do you create a column with several conditions?
Answer: With `numpy.select`, which takes a list of conditions, a list of values and a default, and uses the first condition that is true. For two cases `numpy.where` is enough, and for number ranges `pd.cut`.

Question: What is the difference between cut and qcut?
Answer: `cut` uses edges that I give or edges of equal width, so the groups can have very different sizes. `qcut` chooses the edges so that each group has about the same number of rows.

Question: Should you use inplace=True?
Answer: No. It usually does not save memory, it cannot be used in a chain, and it is deprecated for most methods since pandas 3.1. I assign the result to a name.

## Data types and how to convert them
Two files show the number 100. In one it is a number, in the other the text "100". Adding a column of such texts does not fail, it gives "100100". Types decide what an operation means, how much memory it needs and which gaps are possible. So after reading a file, check the types first.

### The types you meet

| Type | Holds | Gap |
|---|---|---|
| `int64` | whole numbers | not possible |
| `float64` | numbers with a fraction | `NaN` |
| `bool` | True and False | not possible |
| `str` | text (`object` before pandas 3) | `NaN` |
| `datetime64[us]` | date and time | `NaT` |
| `timedelta64[us]` | duration | `NaT` |
| `category` | few repeated values | `NaN` |
| `Int64`, `Float64`, `boolean` | the same as above, with room for gaps | `<NA>` |
| `object` | any Python objects, mixed | depends |

Mind the capital letter: `int64` comes from NumPy and has no gaps, and `Int64` is the **nullable** type of pandas. `object` is a warning sign. The column holds mixed things, and pandas cannot calculate fast with it.

### Text to numbers

`astype` converts and stops with an error at the first value that does not fit. `pd.to_numeric` with `errors="coerce"` turns such values into gaps. Then look at them.

```python
import pandas as pd

raw = pd.Series(["12", " 7", "1,300", "n/a", "3.5"])
print("sum of text:", raw.head(2).sum())

numbers = pd.to_numeric(raw.str.replace(",", ""), errors="coerce")
print(numbers.tolist())
print("could not read:", raw[numbers.isna()].tolist())
```

Output:
```text
sum of text: 12 7
[12.0, 7.0, 1300.0, nan, 3.5]
could not read: ['n/a']
```

Always print what could not be read. If you only write `errors="coerce"` and go on, a new format in next month's file silently empties the column.

### Whole numbers with gaps

```python
import pandas as pd

ages = pd.Series([31, None, 45])
print(ages.dtype, ages.tolist())
whole = ages.astype("Int64")
print(whole.dtype, whole.tolist())
print((whole > 40).tolist())
try:
    ages.astype("int64")
except ValueError as error:
    print("refused:", type(error).__name__)
```

Output:
```text
float64 [31.0, nan, 45.0]
Int64 [31, <NA>, 45]
[False, <NA>, True]
refused: IntCastingNaNError
```

With the nullable type, a comparison with a gap gives `<NA>`, "unknown", and not False. If you use such a mask for filtering, unknown rows are left out. `df.convert_dtypes()` changes all columns of a table to nullable types at once.

### Categories

A column with a million rows and five different values stores the same texts again and again. `category` stores each value once and a small number for each row. It saves memory and makes grouping faster. It can also carry an order.

```python
import pandas as pd

size = pd.Series(["M", "S", "L", "S"] * 1000)
order = pd.CategoricalDtype(["S", "M", "L"], ordered=True)
small = size.astype(order)
print("smaller:", small.memory_usage(deep=True) < size.memory_usage(deep=True) / 5)
print(small.head(4).sort_values().tolist())
print("at least M:", (small >= "M").sum())
print("codes:", small.cat.codes.head(3).tolist())
```

Output:
```text
smaller: True
['S', 'S', 'M', 'L']
at least M: 2000
codes: [1, 0, 2]
```

As text, the sizes would sort as L, M, S. With an ordered category they sort in the order that you gave. Make sure that the list is complete: a value that is not in it becomes a gap, with a warning since pandas 3.1, and later versions will refuse it. Do not use `category` for columns in which nearly every value is different, such as names or ids. There it costs more.

### Numbers have limits

`int64` reaches about 9 times 10 to the 18th power. The smaller types save memory: `int8` holds -128 to 127, `int32` about 2 billion, and `float32` about 7 digits. Results that are too large wrap around without an error, so choose small types only when you know the range, and sum in a larger one.

Money in `float64` has tiny rounding errors: 0.1 + 0.2 is not exactly 0.3. For reports this is harmless if you round at the end. For bookkeeping, store whole cents as `int64`.

### Booleans from files

A column with "yes" and "no" is text, and `astype(bool)` turns **every** text that is not empty into True, "no" included. Use `map({"yes": True, "no": False})`. Values that are not in the dictionary become gaps, so you notice them.

### Exercise

Convert the column `["EUR 12", "EUR 7.5", "free"]` to numbers, where "free" means 0. Print the values and the sum.

### Solution

```python
import pandas as pd

price = pd.Series(["EUR 12", "EUR 7.5", "free"])
clean = pd.to_numeric(price.replace("free", "0").str.removeprefix("EUR "))
print(clean.tolist(), clean.sum())
```

Output:
```text
[12.0, 7.5, 0.0] 19.5
```

There is no `errors="coerce"` here on purpose. If a value with another currency appears later, the program stops, and you decide what to do.

### Key points

- Check `dtypes` first. Text that looks like a number is the most common problem.
- `astype` stops at bad values, `to_numeric(errors="coerce")` makes gaps. Look at what became a gap.
- `int64` cannot hold gaps, `Int64` can.
- `category` saves memory and gives an order for columns with few different values.
- `astype(bool)` is wrong for "yes" and "no". Use `map`.

### Questions

Question: What is the difference between int64 and Int64 in pandas?
Answer: `int64` is the NumPy type and cannot hold missing values, so a column with a gap becomes float64. `Int64` is the nullable type of pandas: it keeps whole numbers and marks gaps as `<NA>`.

Question: When does converting to category help, and when does it hurt?
Answer: It helps when few values repeat many times, because each value is stored once and the rows hold small codes. Memory falls and grouping gets faster. It hurts when nearly all values differ, since the list of categories is then as large as the data and the codes come on top.

Question: What does an object column tell you?
Answer: It holds arbitrary Python objects, often a mix of numbers and text or gaps. Calculations are slow and can fail on single rows. I look at the types of the values with `map(type).value_counts()` and convert to a proper type.

Question: Why is errors="coerce" dangerous?
Answer: Every value that cannot be read becomes a gap without a message. A changed file format can empty a whole column unnoticed. I print or count the values that failed and stop if there are more than expected.

## Find and fill missing values
Real tables have holes. A customer has no age, a sensor sent nothing on Sunday. pandas shows a gap as `NaN`, `NaT` for dates, or `<NA>` for nullable types. The danger is not the hole itself. It is that most functions step over it silently, and your result rests on fewer rows than you think.

### Find them

```python
import pandas as pd

data = pd.DataFrame({
    "name": ["Ana", "Ben", None, "Dan"],
    "age": [31, None, 45, None],
    "city": ["Pune", "", "Oslo", "Lima"],
})
print(data.isna().sum().to_dict())
print("share:", data["age"].isna().mean())
print(data[data.isna().any(axis=1)])
print("equal to itself:", (data["age"] == data["age"]).tolist())
```

Output:
```text
{'name': 1, 'age': 2, 'city': 0}
share: 0.5
  name   age  city
1  Ben   NaN
2  NaN  45.0  Oslo
3  Dan   NaN  Lima
equal to itself: [True, False, True, False]
```

`isna()` gives a table of True and False, and the sum counts per column. `any(axis=1)` asks for each row whether at least one cell is missing. The empty text in `city` is **not** a gap for pandas. Turn it into one with `replace("", None)`.

The last line shows an odd rule: a missing number is not equal to anything, not even to itself. So `df["age"] == None` never finds a gap. Use `isna()`.

### How calculations treat gaps

| Operation | Behavior |
|---|---|
| `sum`, `mean`, `min`, `max` | skip gaps |
| `count()` | counts only values that exist |
| `len(df)`, `size` | counts all rows |
| `a + b` | a gap if either side has one |
| comparison such as `a > 3` | False for `NaN`, `<NA>` for nullable types |
| `groupby("key")` | drops rows whose key is missing, unless `dropna=False` |
| `sort_values` | gaps go to the end |

The sum of a column that is completely empty is 0. If you want a gap there, write `sum(min_count=1)`.

### Drop or fill

```python
import pandas as pd

data = pd.DataFrame({
    "shop": ["a", "a", "a", "b", "b"],
    "temp": [20.0, None, 24.0, None, 10.0],
    "note": [None, None, None, None, "ok"],
})
print("rows left:", len(data.dropna()), len(data.dropna(subset=["temp"])))
print("zero   ", data["temp"].fillna(0).tolist())
print("median ", data["temp"].fillna(data["temp"].median()).tolist())
by_shop = data.groupby("shop")["temp"].transform("mean")
print("by shop", data["temp"].fillna(by_shop).tolist())
print("forward", data.groupby("shop")["temp"].ffill().tolist())
print("line   ", data["temp"].interpolate().tolist())
```

Output:
```text
rows left: 1 3
zero    [20.0, 0.0, 24.0, 0.0, 10.0]
median  [20.0, 20.0, 24.0, 20.0, 10.0]
by shop [20.0, 22.0, 24.0, 10.0, 10.0]
forward [20.0, 20.0, 24.0, nan, 10.0]
line    [20.0, 22.0, 24.0, 17.0, 10.0]
```

- `dropna()` removes every row with **any** gap. With one nearly empty column, that is almost the whole table. Name the columns that matter with `subset`.
- `fillna(0)` is right only if a gap really means zero, such as "no order on that day".
- The mean or median of the group is a better guess than the one of the whole table.
- `ffill` carries the last known value forward. It fits prices and states that stay valid until they change. Always group first, or the value of one shop flows into the next.
- `interpolate` draws a straight line between neighbors. It fits measurements over time. The line here even crossed from shop a to shop b, which makes no sense, so group first here too.

### Decide by the reason

Ask why the value is missing before you fill it. If older people skip the question about age, then the median of the others is wrong for them. Keep a trace when you fill: `df["age_missing"] = df["age"].isna()` before `fillna`. Then you and any model can still see which values were guessed.

For a report, it is often most honest to leave the gap and write "mean age 38, known for 72 percent of customers".

### Combine two sources

`a.combine_first(b)` takes the values of `a` and fills its gaps from `b`, matched by index. It is the right tool for "use the new phone number, otherwise the old one".

### Exercise

A table has `day` 1 to 5 and `sold` `[4, None, 6, None, 5]`. The shop says that days without a record had no sales. Compute the mean of `sold` as it is and after the right correction.

### Solution

```python
import pandas as pd

sales = pd.DataFrame({"day": [1, 2, 3, 4, 5], "sold": [4, None, 6, None, 5]})
print("as it is:", sales["sold"].mean(), "from", sales["sold"].count(), "days")
print("with zeros:", sales["sold"].fillna(0).mean())
```

Output:
```text
as it is: 5.0 from 3 days
with zeros: 3.0
```

Here a gap means zero, because the shop told us. Without that information, 5.0 would be the better answer, together with the number of days.

### Key points

- Count gaps with `isna().sum()` before you calculate, and never compare with `==`.
- Most functions skip gaps, so report how many values a mean rests on.
- Use `dropna(subset=...)`, not a bare `dropna()`.
- Choose the fill by the reason for the gap, and fill within groups.
- Keep a flag column when you replace gaps by guesses.

### Questions

Question: Why does `df["age"] == None` or `== np.nan` never find missing values?
Answer: A missing value is not equal to anything, not even to itself. So each comparison gives False. `isna()` is the function that tests for gaps.

Question: What is the difference between count and size?
Answer: `count` counts only values that are not missing, for each column. `size` or `len` counts all rows. If I divide a sum by the wrong one, the mean is wrong.

Question: You run dropna and lose 90 percent of the rows. What happened?
Answer: `dropna` removes each row that has a gap in any column, and one column is probably almost empty. I look at the gaps per column, drop that column or pass `subset` with the columns that I need.

Question: When is forward fill the right choice?
Answer: When the value stays valid until the next record, such as a price, an address or the state of a machine. The rows must be sorted by time, and I fill within each group so that values do not pass from one item to the next.

## Clean text columns
Names with spaces, cities in three spellings, a product code hidden in a description: text needs the most cleaning. Every text column has the accessor `.str`, which applies a text method to all rows and leaves gaps alone.

### The daily tools

```python
import pandas as pd

city = pd.Series(["  Pune ", "PUNE", "pune", None, "New  Delhi"])
clean = city.str.strip().str.replace(r"\s+", " ", regex=True).str.title()
print(clean.tolist())
print("before", city.nunique(), "after", clean.nunique())
```

Output:
```text
['Pune', 'Pune', 'Pune', nan, 'New Delhi']
before 4 after 2
```

Three spellings became one. `strip` removes spaces at both ends. The pattern `\s+` means "one or more spaces", and `regex=True` says that it is a pattern and not plain text. Without `regex=True`, `str.replace` looks for the exact characters.

| Method | Does |
|---|---|
| `str.lower()`, `str.upper()`, `str.title()` | change the case |
| `str.len()` | length |
| `str.contains("x")` | True or False, a pattern by default |
| `str.startswith("x")` | exact start, no pattern |
| `str[:3]` | first three characters |
| `str.split(",")` | list of parts |
| `str.cat(other, sep=" ")` | join with another column |
| `str.zfill(5)` | fill with zeros on the left |

### Search

`str.contains` reads its argument as a pattern. A point then means "any character", and `(` can raise an error. For plain text write `regex=False`. For rows with gaps, `na=False` says that a gap counts as no match, so the mask can always be used for filtering.

```python
import pandas as pd

notes = pd.Series(["Paid 5.00", "paid 5100", None, "open"])
print(notes.str.contains("5.00").tolist())
print(notes.str.contains("5.00", regex=False, na=False).tolist())
print(notes[notes.str.contains("paid", case=False, na=False)].tolist())
```

Output:
```text
[True, True, False, False]
[True, False, False, False]
['Paid 5.00', 'paid 5100']
```

The first line shows a typical trap: "5100" matches, because the point in the pattern matches any character. The gap counts as no match here, because the column has the type `str` of pandas 3. In an `object` column, as in older versions, the result for a gap is a gap, and filtering with it fails. With `na=False` your code is right in both cases.

### Take text apart

`split` with `expand=True` makes one column for each part. `extract` takes the parts that you describe in a pattern with **groups** in round brackets.

```python
import pandas as pd

data = pd.DataFrame({
    "person": ["Ana Diaz", "Ben van Dyk"],
    "item": ["TEA-250g", "RICE-5kg"],
})
data[["first", "rest"]] = data["person"].str.split(" ", n=1, expand=True)
pattern = r"^(?P<product>[A-Z]+)-(?P<amount>\d+)(?P<unit>\w+)$"
parts = data["item"].str.extract(pattern)
parts["amount"] = parts["amount"].astype(int)
print(data.drop(columns="item"))
print(parts)
```

Output:
```text
        person first     rest
0     Ana Diaz   Ana     Diaz
1  Ben van Dyk   Ben  van Dyk
  product  amount unit
0     TEA     250    g
1    RICE       5   kg
```

`n=1` splits only at the first space. In the pattern, `[A-Z]+` is one or more capital letters, `\d+` is digits, `\w+` is letters or digits, and `(?P<name>...)` gives the column its name. A row that does not match the pattern gets gaps in all columns, so count them afterwards. Extracted parts are text, so convert numbers.

### Lists in cells

A cell such as "red,blue" holds two values. `explode` gives each its own row.

```python
import pandas as pd

shirts = pd.DataFrame({"id": [1, 2], "colors": ["red,blue", "blue"]})
long = shirts.assign(color=shirts["colors"].str.split(",")).explode("color")
print(long[["id", "color"]])
print(shirts["colors"].str.get_dummies(sep=","))
```

Output:
```text
   id color
0   1   red
0   1  blue
1   2  blue
   blue  red
0     1    1
1     1    0
```

After `explode`, the index has repeated labels, because both rows come from the same source row. `str.get_dummies` makes a column of zeros and ones for each value, which is useful for models.

### Many spellings of the same thing

First make the text regular: strip, one case, one kind of space. Then look at `value_counts()`, and repair the rest with a dictionary: `replace({"Bombay": "Mumbai"})`. Keep this dictionary in one place in your code. Lists of rules spread over many cells cannot be checked by anybody. For matching names with typing errors there are special packages for fuzzy matching. Check their results by hand.

### Exercise

From `["order 17: 2 x tea", "order 18: 10 x milk", "note"]`, extract the order number, the quantity and the product into three columns. Print the table and the number of rows that did not match.

### Solution

```python
import pandas as pd

lines = pd.Series(["order 17: 2 x tea", "order 18: 10 x milk", "note"])
found = lines.str.extract(r"order (?P<order>\d+): (?P<qty>\d+) x (?P<product>\w+)")
print(found)
print("not matched:", found["order"].isna().sum())
```

Output:
```text
  order  qty product
0    17    2     tea
1    18   10    milk
2   NaN  NaN     NaN
not matched: 1
```

The count of unmatched rows belongs in every script of this kind. It is how you notice that somebody changed the format.

### Key points

- `.str` applies text methods to the whole column and leaves gaps as gaps.
- Regularize first: strip, one case, one kind of space. Then count the values.
- `str.contains` uses patterns by default. Use `regex=False` for plain text and `na=False` for filters.
- `extract` with named groups takes text apart, and rows without a match become gaps.
- `explode` turns lists in cells into rows.

### Questions

Question: How do you filter rows whose description contains "tea", also when some descriptions are missing?
Answer: `df[df["description"].str.contains("tea", case=False, na=False)]`. `na=False` treats gaps as no match. Without it, what the mask holds for the gaps depends on the column type, and a mask with gaps can fail.

Question: What does str.extract return, and what happens to rows that do not match?
Answer: It returns a table with one column for each group in the pattern. Rows without a match get missing values in all these columns. I count them to notice changed formats.

Question: How do you normalize a city column with many spellings?
Answer: I strip spaces, unify the case and collapse repeated spaces, then look at the value counts. Remaining variants go into one dictionary that I use with `replace`. At the end I check the list of distinct values again.

Question: A cell holds comma-separated tags. How do you count how often each tag occurs?
Answer: I split the text into lists, use `explode` to get one row per tag, strip spaces and call `value_counts`. If a row may repeat a tag, I drop duplicates of row and tag first.

## Sort, rank and remove duplicates
"The ten largest orders." "The newest address of each customer." "Which place did our shop take?" These questions are about order. And before you count anything, you must be sure that no row is there twice.

### Sorting

```python
import pandas as pd

runs = pd.DataFrame({
    "name": ["Ana", "Ben", "Cyd", "Dan"],
    "team": ["red", "blue", "red", "blue"],
    "time": [52.1, 49.8, None, 52.1],
})
print(runs.sort_values(["team", "time"], ascending=[True, False]))
print(runs.nsmallest(2, "time")["name"].tolist())
print(runs.sort_values("name", key=lambda s: s.str[-1])["name"].tolist())
```

Output:
```text
  name  team  time
3  Dan  blue  52.1
1  Ben  blue  49.8
0  Ana   red  52.1
2  Cyd   red   NaN
['Ben', 'Ana']
['Ana', 'Cyd', 'Ben', 'Dan']
```

- Give a list of columns to break ties, and a list of directions to go with it.
- Gaps go to the end in both directions. `na_position="first"` puts them on top, which is good for checking.
- `nsmallest` and `nlargest` are shorter and faster than sorting when you need only a few rows.
- `key` changes what is compared, for example `key=lambda s: s.str.lower()` to ignore the case.

Rows keep their labels when you sort. If two rows are equal, the default method does not promise to keep their order. Pass `kind="stable"` when that matters.

### Ranking

`rank` gives each value its place. Ties need a rule.

```python
import pandas as pd

points = pd.Series([90, 75, 90, 60], index=["Ana", "Ben", "Cyd", "Dan"])
table = pd.DataFrame({
    method: points.rank(ascending=False, method=method)
    for method in ("average", "min", "dense", "first")
})
print(table)
```

Output:
```text
     average  min  dense  first
Ana      1.5  1.0    1.0    1.0
Ben      3.0  3.0    2.0    3.0
Cyd      1.5  1.0    1.0    2.0
Dan      4.0  4.0    3.0    4.0
```

| Method | Two tied at the top | Next place |
|---|---|---|
| `average` | 1.5 and 1.5 | 3 |
| `min` | 1 and 1 | 3, as in sports |
| `dense` | 1 and 1 | 2, no gap |
| `first` | 1 and 2, by order in the table | 3 |

If you know SQL, `min` is `RANK`, `dense` is `DENSE_RANK` and `first` is `ROW_NUMBER`. With `groupby("team")["time"].rank()` you get places within each group.

### Duplicates

Decide what "the same" means. Two rows that are equal in all columns are probably a double import. Two rows with the same customer and different addresses are not a mistake but a history.

```python
import pandas as pd

moves = pd.DataFrame({
    "customer": [1, 2, 1, 1, 2],
    "date": pd.to_datetime(
        ["2026-01-05", "2026-02-01", "2026-03-10", "2026-03-10", "2025-11-30"]
    ),
    "city": ["Pune", "Oslo", "Goa", "Goa", "Lima"],
})
print("full copies:", moves.duplicated().sum())
clean = moves.drop_duplicates()
newest = clean.sort_values("date").drop_duplicates("customer", keep="last")
print(newest.sort_values("customer"))
print(clean[clean.duplicated("customer", keep=False)].shape)
```

Output:
```text
full copies: 1
   customer       date  city
2         1 2026-03-10   Goa
1         2 2026-02-01  Oslo
(4, 3)
```

`drop_duplicates("customer", keep="last")` after sorting by date is the standard recipe for "the newest row of each customer". `keep=False` marks **all** rows of a repeated key, not only the later ones. That is what you want when you look at the problem.

> Never write `drop_duplicates()` just to make a number look right. First find out why the rows repeat. Often a join before it is wrong, and then the sums are wrong as well.

### Order the index

`sort_index()` sorts by the row labels, which is what you want after collecting tables with dates as labels. Slices such as `df.loc["2026-01":"2026-03"]` are fast on a sorted index and can fail on an unsorted one. To sort by a column and by the index together, give the index a name and use that name in `sort_values`, as if it were a column.

### Check your key

When a column must be unique, say so in the code. `assert df["order_id"].is_unique` stops the script on the day when the source changes. `df.set_index("order_id", verify_integrity=True)` does the same while setting the index.

### Exercise

From the table `team` `[a, a, b, b, b]`, `player` `[p, q, r, s, t]`, `goals` `[3, 5, 2, 7, 7]`, find the best player of each team. If two are tied, show both.

### Solution

```python
import pandas as pd

goals = pd.DataFrame({
    "team": list("aabbb"), "player": list("pqrst"), "goals": [3, 5, 2, 7, 7]
})
place = goals.groupby("team")["goals"].rank(ascending=False, method="min")
print(goals[place == 1])
```

Output:
```text
  team player  goals
1    a      q      5
3    b      s      7
4    b      t      7
```

Sorting and `drop_duplicates("team")` would show only one of the tied players. Ask which behavior is wanted. Interviewers often leave this open on purpose.

### Key points

- `sort_values` takes several columns and directions, and gaps go last.
- `nlargest` and `nsmallest` are the short way to a top list.
- `rank` needs a rule for ties: `min`, `dense` and `first` match the SQL functions.
- Sort by date, then `drop_duplicates(key, keep="last")` gives the newest row per key.
- Find the cause of duplicates before you remove them.

### Questions

Question: How do you get the most recent record for each customer?
Answer: I sort by date and call `drop_duplicates("customer", keep="last")`. Another way is `df.loc[df.groupby("customer")["date"].idxmax()]`. I also decide what happens when a customer has two records on the same date.

Question: What is the difference between rank with method min and dense?
Answer: Both give tied values the same place. With `min` the next place skips numbers, so after two firsts comes third. With `dense` the next place is second.

Question: What does duplicated(keep=False) do?
Answer: It marks every row whose key occurs more than once, also the first one. With the default, the first occurrence is not marked. `keep=False` is useful to show all the rows in conflict next to each other.

Question: After a merge you find duplicate rows. Is drop_duplicates the solution?
Answer: Usually not. The key was not unique in one of the tables, so rows were multiplied. I check the key, repair the table or the join, and use `validate` in the merge. Dropping rows afterwards can also remove real repeated orders.
