---
title: Your first tables
level: basic
---

## Install pandas and build a first table
You have a file with 50,000 orders and three questions: which shop sells most, which orders are missing a price, and how did sales change since May? In plain Python you would write loops and dictionaries for each question. **pandas** gives you a table object with these operations built in. Most work with tabular data in Python goes through it.

### Install it

Use a virtual environment, so that each project has its own versions.

```bash
python -m venv .venv
source .venv/bin/activate
pip install pandas
```

On Windows, the second line is `.venv\Scripts\activate`. Some file types need an extra package: `openpyxl` for Excel files and `pyarrow` for Parquet files. The second one also makes text columns faster, so many people always install it. By habit everybody imports pandas under the short name `pd`.

### DataFrame, Series and index

```python
import pandas as pd

orders = pd.DataFrame({
    "shop": ["Pune", "Oslo", "Pune", "Lima"],
    "items": [2, 5, 1, 3],
    "price": [4.5, 3.0, 20.0, 7.25],
})
print(orders)
print(orders.shape)
print(orders.dtypes)
```

Output:
```text
   shop  items  price
0  Pune      2   4.50
1  Oslo      5   3.00
2  Pune      1  20.00
3  Lima      3   7.25
(4, 3)
shop         str
items      int64
price    float64
dtype: object
```

There are three parts to know.

- A **DataFrame** is the table. You can build it from a dictionary: each key becomes a column name, and each list becomes a column. All lists must have the same length.
- A **Series** is one column: values of one type, plus a name. `orders["items"]` gives you one.
- The **index** is the set of row labels, printed on the left. If you give none, pandas uses 0, 1, 2 and so on. The labels are not a column, and they stay with their rows when you sort or filter.

`shape` is the number of rows and columns. `dtypes` shows the type of each column: `int64` for whole numbers, `float64` for numbers with a fraction, and `str` for text. In versions before pandas 3, text columns showed up as `object`.

### Calculate with whole columns

You do not loop over rows. You write a formula for columns, and pandas applies it to each row.

```python
import pandas as pd

orders = pd.DataFrame({
    "shop": ["Pune", "Oslo", "Pune", "Lima"],
    "items": [2, 5, 1, 3],
    "price": [4.5, 3.0, 20.0, 7.25],
})
orders["total"] = orders["items"] * orders["price"]
print(orders["total"].sum(), orders["total"].mean())
print(orders.groupby("shop")["total"].sum())
```

Output:
```text
65.75 16.4375
shop
Lima    21.75
Oslo    15.00
Pune    29.00
Name: total, dtype: float64
```

The first line creates a new column from two others. `sum()` and `mean()` turn a column into one number. `groupby` answers the question "which shop sells most": it collects the rows of each shop and adds them up. It has its own chapter later.

### Other ways to build a table

A list of dictionaries is common when data comes from a web service. Each dictionary is a row, and a missing key becomes a gap.

```python
import pandas as pd

rows = [{"name": "Ana", "age": 31}, {"name": "Ben"}]
people = pd.DataFrame(rows, index=["p1", "p2"])
print(people)
ages = pd.Series([31, 28], index=["Ana", "Ben"], name="age")
print(ages["Ben"], ages.name)
```

Output:
```text
   name   age
p1  Ana  31.0
p2  Ben   NaN
28 age
```

The gap is shown as `NaN`, "not a number". It also turned the ages into numbers with a fraction, because `int64` has no way to store a gap. A later lesson shows how to avoid that.

> Column names are case sensitive. `orders["Total"]` raises a `KeyError` when the column is called `total`. Print `orders.columns.tolist()` when you are not sure, because names from files often have spaces at the end.

### When not to use pandas

For a handful of values, a list or a dictionary is simpler. For data that does not fit in memory, or that many users change at the same time, use a database. pandas keeps the whole table in the memory of one process. For pure number grids without column names, such as images, use NumPy, on which pandas is built.

### Exercise

Build a table with the columns `product` (tea, milk, bread), `stock` (10, 0, 4) and `price` (3.0, 1.5, 2.0). Add a column `value`, which is stock times price, and print the total value of the stock.

### Solution

```python
import pandas as pd

goods = pd.DataFrame({
    "product": ["tea", "milk", "bread"],
    "stock": [10, 0, 4],
    "price": [3.0, 1.5, 2.0],
})
goods["value"] = goods["stock"] * goods["price"]
print(goods)
print("total", goods["value"].sum())
```

Output:
```text
  product  stock  price  value
0     tea     10    3.0   30.0
1    milk      0    1.5    0.0
2   bread      4    2.0    8.0
total 38.0
```

One formula fills the column for all rows. If you find yourself writing `for` over rows, there is nearly always a formula for whole columns.

### Key points

- A DataFrame is a table, a Series is one column, and the index holds the labels of the rows.
- Build a table from a dictionary of columns or from a list of rows.
- Write formulas for whole columns and not loops over rows.
- `shape` and `dtypes` are the first two things to look at.

### Questions

Question: What is the difference between a Series and a DataFrame?
Answer: A Series is one column of values with one type and an index. A DataFrame is a table of several Series that share the same index. Selecting one column of a DataFrame gives a Series.

Question: What is the index of a DataFrame?
Answer: It is the set of labels for the rows. By default it counts from 0. It can also hold names or dates. pandas uses it to find rows and to line up data from different tables.

Question: Why did a column of ages turn into numbers with a fraction after one value was missing?
Answer: The gap is stored as NaN, which is a floating point value. The ordinary integer type cannot hold it, so the whole column becomes float64. The nullable type Int64 keeps whole numbers together with gaps.

Question: When would you not use pandas?
Answer: When the data is much larger than memory, when many users change it at the same time, or when it is just a few values. A database fits the first two cases, and plain Python the last one.

## Read and write files
Data arrives as files: CSV exports, Excel sheets, JSON from a service, tables in a database. Reading looks easy, one line, and that line is where many silent errors begin. A number becomes text, a leading zero disappears, or a column of dates stays text. This lesson shows how to read with your eyes open.

### CSV files

A CSV file is text with a separator between values. It holds no types, so pandas guesses them.

```python
from io import StringIO

import pandas as pd

text = """code;date;amount;note
00123;05/03/2026;1.250,50;first
00456;06/03/2026;;NA
"""
guess = pd.read_csv(StringIO(text), sep=";")
print(guess)
print(guess.dtypes.astype(str).to_dict())

right = pd.read_csv(
    StringIO(text), sep=";", decimal=",", thousands=".",
    dtype={"code": "str"}, parse_dates=["date"], date_format="%d/%m/%Y",
)
print(right)
print(right.dtypes.astype(str).to_dict())
```

Output:
```text
   code        date    amount   note
0   123  05/03/2026  1.250,50  first
1   456  06/03/2026       NaN    NaN
{'code': 'int64', 'date': 'str', 'amount': 'str', 'note': 'str'}
    code       date  amount   note
0  00123 2026-03-05  1250.5  first
1  00456 2026-03-06     NaN    NaN
{'code': 'str', 'date': 'datetime64[us]', 'amount': 'float64', 'note': 'str'}
```

`StringIO` makes a text behave like a file, so the example needs no file on your disk. With a real file you pass its path.

The first version lost the zeros of the code, left the date and the amount as text, and read `NA` as a gap. The second states what we know:

- `sep` is the separator, a comma by default.
- `decimal` and `thousands` describe how numbers are written.
- `dtype` fixes the type of columns. Codes, postal codes and phone numbers are text, even if they consist of digits.
- `parse_dates` with `date_format` turns text into dates. Without a format, `05/03` can be read as May 3 or March 5.

### Options that you will need

| Option | Use |
|---|---|
| `usecols=["a", "b"]` | read only these columns, saves time and memory |
| `nrows=100` | read the first rows, to look at a large file |
| `skiprows=3` | skip lines above the header |
| `header=None, names=[...]` | the file has no line with names |
| `encoding="latin-1"` | the file is not in UTF-8 |
| `na_values=["-", "unknown"]` | more texts that mean a gap |
| `keep_default_na=False` | do not read texts such as "NA" as gaps |
| `on_bad_lines="warn"` | go on when a line has too many values |

By default, texts such as `NA`, `N/A`, `null`, `None` and an empty field become gaps. That is a problem when `NA` is the code for Namibia.

### Other sources

| Source | Read | Write |
|---|---|---|
| CSV | `pd.read_csv` | `to_csv` |
| Excel | `pd.read_excel(path, sheet_name="May")` | `to_excel` |
| JSON | `pd.read_json`, `pd.json_normalize` | `to_json` |
| Parquet | `pd.read_parquet` | `to_parquet` |
| Database | `pd.read_sql` | `to_sql` |
| Tables on a web page | `pd.read_html` | `to_html` |

**Parquet** is the best choice for data that you store for yourself. It keeps the types, is much smaller than CSV, and lets you load only some columns. Use CSV to exchange data with people and other programs.

### From a database

```python
import sqlite3

import pandas as pd

connection = sqlite3.connect(":memory:")
sales = pd.DataFrame({"city": ["Pune", "Oslo", "Pune"], "total": [9, 15, 20]})
sales.to_sql("sales", connection, index=False)

query = "SELECT city, SUM(total) AS total FROM sales WHERE city = ? GROUP BY city"
print(pd.read_sql(query, connection, params=("Pune",)))
connection.close()
```

Output:
```text
   city  total
0  Pune     29
```

Let the database filter and add up before the data travels to you. Pass values with `params` and never build the query by joining strings, or a strange input can change the query. For other databases you pass an SQLAlchemy engine.

### Nested JSON

Web services return objects inside objects. `json_normalize` makes a flat table.

```python
import pandas as pd

answer = [
    {"id": 1, "user": {"name": "Ana"}, "items": [{"sku": "a", "qty": 2}]},
    {"id": 2, "user": {"name": "Ben"}, "items": [{"sku": "b", "qty": 1},
                                                 {"sku": "c", "qty": 4}]},
]
print(pd.json_normalize(answer, "items", ["id", ["user", "name"]]))
```

Output:
```text
  sku  qty id user.name
0   a    2  1       Ana
1   b    1  2       Ben
2   c    4  2       Ben
```

The second argument names the list that gives the rows. The third names the outer fields to repeat on each row.

### Writing

`to_csv` writes the index as a first column without a name. When you read the file again, you get a column called `Unnamed: 0`. So write `df.to_csv("out.csv", index=False)`, unless the index carries information.

### Exercise

Read this text so that `zip` keeps its zeros, `day` is a date and the word `none` in `score` counts as a gap: `"zip,day,score\n01234,2026-05-01,7\n00099,2026-05-02,none\n"`. Print the types and the number of gaps in `score`.

### Solution

```python
from io import StringIO

import pandas as pd

text = "zip,day,score\n01234,2026-05-01,7\n00099,2026-05-02,none\n"
data = pd.read_csv(
    StringIO(text), dtype={"zip": "str"}, parse_dates=["day"], na_values=["none"]
)
print(data)
print(data.dtypes.astype(str).to_dict(), data["score"].isna().sum())
```

Output:
```text
     zip        day  score
0  01234 2026-05-01    7.0
1  00099 2026-05-02    NaN
{'zip': 'str', 'day': 'datetime64[us]', 'score': 'float64'} 1
```

The date is in the form year, month, day, which pandas reads safely without a format.

### Key points

- CSV holds no types. State the types of codes and dates yourself.
- Check the separator, the decimal sign and the encoding when numbers arrive as text.
- Read only the columns you need with `usecols`.
- Use Parquet for your own data, and `index=False` when you write CSV.
- Let the database filter, and pass values as parameters.

### Questions

Question: Postal codes lose their leading zeros after read_csv. Why, and what do you do?
Answer: The file has only digits in this column, so pandas guesses a number, and numbers have no leading zeros. I pass `dtype={"zip": "str"}` when reading. Converting afterwards is too late, because the zeros are already lost.

Question: Why is Parquet better than CSV for storing intermediate tables?
Answer: It keeps the column types, compresses well and stores data by column, so I can load only some columns quickly. CSV must be parsed as text each time and loses types. CSV is still useful for exchange with other programs and people.

Question: After saving and loading a CSV, there is a column named Unnamed: 0. Where does it come from?
Answer: The index was written as a column without a name. I write with `index=False`, or read it back with `index_col=0` if the index matters.

Question: Should you load a whole database table and filter it in pandas?
Answer: Usually not. The database can filter and aggregate close to the data and send only the result. That saves network time and memory. I load detailed rows only when I need calculations that are hard to express in SQL.

## Look at a table before you use it
You loaded a table. Before you calculate anything, find out what is in it. Five minutes of looking save hours of explaining wrong numbers later. This lesson is a fixed routine that you can use on every new table.

### Size, types and a few rows

```python
import pandas as pd

visits = pd.DataFrame({
    "user": ["ana", "ben", "ana", "cyd", "ben", "ana"],
    "page": ["home", "shop", "shop", "home", None, "help"],
    "seconds": [12, 40, 33, 5, 8, 900],
})
print(visits.head(2))
print(visits.sample(2, random_state=1))
visits.info()
```

Output:
```text
  user  page  seconds
0  ana  home       12
1  ben  shop       40
  user  page  seconds
2  ana  shop       33
1  ben  shop       40
<class 'pandas.DataFrame'>
RangeIndex: 6 entries, 0 to 5
Data columns (total 3 columns):
 #   Column   Non-Null Count  Dtype
---  ------   --------------  -----
 0   user     6 non-null      str
 1   page     5 non-null      str
 2   seconds  6 non-null      int64
dtypes: int64(1), str(2)
memory usage: 276.0 bytes
```

- `head(n)` and `tail(n)` show the first and last rows.
- `sample(n)` shows random rows. Files are often sorted, so the first rows look alike and hide problems. `random_state` makes the choice repeatable.
- `info()` prints the number of rows, the type of each column and how many values are **not** missing. Here `page` has 5 of 6.

### Numbers at a glance

`describe()` computes the count, mean, standard deviation, smallest and largest value and the quartiles of each number column.

```python
import pandas as pd

visits = pd.DataFrame({
    "user": ["ana", "ben", "ana", "cyd", "ben", "ana"],
    "seconds": [12, 40, 33, 5, 8, 900],
})
print(visits.describe().round(1))
print(visits["seconds"].nlargest(2))
```

Output:
```text
       seconds
count      6.0
mean     166.3
std      359.7
min        5.0
25%        9.0
50%       22.5
75%       38.2
max      900.0
5    900
1     40
Name: seconds, dtype: int64
```

The mean is far above the median, which is the line `50%`. So a few huge values pull it up, here a visit of 900 seconds, probably a page that was left open. Always compare these two.

### Categories

For text columns, count the values.

```python
import pandas as pd

page = pd.Series(["home", "shop", "Shop", "home", None, "help "], name="page")
print(page.value_counts(dropna=False))
print("different values:", page.nunique())
print("shares:", page.value_counts(normalize=True).round(2).to_dict())
```

Output:
```text
page
home     2
shop     1
Shop     1
NaN      1
help     1
Name: count, dtype: int64
different values: 4
shares: {'home': 0.4, 'shop': 0.2, 'Shop': 0.2, 'help ': 0.2}
```

`value_counts` leaves out gaps unless you say `dropna=False`. The list also shows problems: `Shop` and `shop` are one page, and `help ` has a space at the end. `normalize=True` gives shares.

### Relations between columns

A quick look at two columns together finds errors that single columns hide. `pd.crosstab(df["user"], df["page"])` counts the pairs of two categories. `df.groupby("page")["seconds"].median()` compares a number between groups. `df["a"].corr(df["b"])` measures how closely two number columns follow a line. Also test rules that must hold, for example `(df["end"] >= df["start"]).all()`. If the answer is False, show the rows that break the rule before you go on.

### Questions to ask every table

1. What is one row? One order, or one product within an order?
2. Which columns together identify a row, and is that really unique?
3. Are the smallest and largest values possible?
4. Which columns have gaps, and is a gap written as 0, -1 or an empty text?
5. Which period does it cover, and is the last day complete?

The second question has a quick test: `df.duplicated(["order", "product"]).sum()` must be 0 if these two columns identify a row.

### Show more of the table

pandas cuts wide and long tables when it prints them. You can change that.

| Setting | Effect |
|---|---|
| `pd.set_option("display.max_columns", None)` | show all columns |
| `pd.set_option("display.max_rows", 200)` | show more rows |
| `pd.set_option("display.max_colwidth", 80)` | longer texts |
| `pd.set_option("display.precision", 2)` | fewer digits |
| `df.T` | swap rows and columns, good for one wide row |
| `print(df.to_string())` | print everything once |

These settings change only what you see, not the data. In a notebook, use `with pd.option_context("display.max_rows", 200):` to limit the change to one block.

### Exercise

For the table `{"id": [1, 2, 2, 4], "temp": [21.5, 19.0, 19.0, -99.0]}`, write three checks: is `id` unique, how many rows are full copies, and which rows have a temperature below -50?

### Solution

```python
import pandas as pd

data = pd.DataFrame({"id": [1, 2, 2, 4], "temp": [21.5, 19.0, 19.0, -99.0]})
print("id unique:", data["id"].is_unique)
print("full copies:", data.duplicated().sum())
print(data[data["temp"] < -50])
```

Output:
```text
id unique: False
full copies: 1
   id  temp
3   4 -99.0
```

The value -99 is a hidden gap from a device. If you computed the mean now, it would be far too low.

### Key points

- Look at `info()`, `describe()`, `sample()` and `value_counts()` for every new table.
- A mean far from the median points to extreme values.
- Use `value_counts(dropna=False)`, or the gaps stay hidden.
- Find out what one row is and test that its key is unique.

### Questions

Question: You get an unknown CSV file. What are your first steps in pandas?
Answer: I read a few rows, check the types and the number of missing values with `info()`, and look at ranges with `describe()` and at categories with `value_counts`. Then I find out what one row stands for, test the key for duplicates and look at a random sample.

Question: Why use sample and not only head?
Answer: Files are often sorted by date or id, so the first rows look alike and are often the oldest. A random sample shows more kinds of rows, such as later formats, gaps and strange values.

Question: The mean of a column is ten times the median. What does this tell you?
Answer: The distribution has a long tail or a few extreme values. I look at the largest values to see whether they are errors or real. For a typical value I report the median.

Question: Does value_counts show missing values?
Answer: Not by default. I pass `dropna=False` to count them too. Otherwise the shares refer only to the rows that have a value.

## Select rows and columns with loc and iloc
Nearly every task starts with choosing: these columns, those rows. pandas has several ways, and they look alike. If you learn two of them well, `loc` and `iloc`, you can do everything and read everybody's code.

### Columns

`df["price"]` gives one column as a Series. `df[["shop", "price"]]` gives a smaller table. Mind the double brackets: the inner pair is a list of names. `df.price` also works for reading, but it fails for names with spaces and for names that are already methods, such as `count`. So use the brackets.

### loc by label, iloc by position

```python
import pandas as pd

cities = pd.DataFrame(
    {"temp": [31, 4, 19, 27], "rain": [0, 7, 2, 9]},
    index=["pune", "oslo", "lima", "goa"],
)
print(cities.loc["oslo", "temp"], cities.iloc[1, 0])
print(cities.loc["pune":"lima", ["rain"]])
print(cities.iloc[0:2])
```

Output:
```text
4 4
      rain
pune     0
oslo     7
lima     2
      temp  rain
pune    31     0
oslo     4     7
```

Both take rows first and columns second.

- `loc` uses labels of the index and names of columns.
- `iloc` uses positions, counted from 0, like a Python list.

Look at the slices. `loc["pune":"lima"]` **includes** the last label, and `iloc[0:2]` stops **before** position 2. With labels there is no natural "one before the end", so pandas includes it.

If you leave out the columns, you get all of them. A colon means "all": `df.loc[:, "temp"]`.

### Filter with a condition

A comparison gives a column of True and False, a **mask**. Used in brackets, it keeps the rows with True.

```python
import pandas as pd

cities = pd.DataFrame({
    "city": ["Pune", "Oslo", "Lima", "Goa"],
    "temp": [31, 4, 19, 27],
    "rain": [0, 7, 2, 9],
})
warm = cities["temp"] > 15
print(warm.tolist(), warm.sum())
print(cities.loc[warm & (cities["rain"] > 0), ["city", "temp"]])
print(cities[cities["city"].isin(["Oslo", "Goa"]) | ~warm]["city"].tolist())
```

Output:
```text
[True, False, True, True] 3
   city  temp
2  Lima    19
3   Goa    27
['Oslo', 'Goa']
```

Combine masks with `&` (and), `|` (or) and `~` (not). Put **brackets around each comparison**, because `&` binds more tightly than `>`. The words `and`, `or` and `not` do not work: a whole column is neither true nor false, and you get the error "The truth value of a Series is ambiguous".

`warm.sum()` counts the True values, since True counts as 1. `warm.mean()` gives their share.

### Useful conditions

| Condition | Meaning |
|---|---|
| `s.isin(["a", "b"])` | the value is one of these |
| `s.between(10, 20)` | from 10 to 20, both included |
| `s.isna()`, `s.notna()` | missing or not |
| `s.str.contains("tea", na=False)` | the text contains something |
| `~mask` | the opposite |

### query for readable filters

`df.query("temp > 15 and rain > 0")` does the same with less noise. Inside the text you may use `and` and `or`, and `@limit` refers to a Python variable. Column names with spaces go into backticks. Never build a query text from input that a stranger typed, because it is evaluated as code.

### One row, one value, first match

`df.loc[label]` for one label gives the row as a Series. If the label occurs several times, you get a table with all of these rows. For single values in a loop, `df.at[label, column]` is faster than `loc`. To get the first row that matches, write `df[mask].iloc[0]`, and check first that there is one, or you get an `IndexError`.

> After filtering, the labels stay as they were: 0, 2, 3. So `iloc[1]` and `loc[1]` are now different things. Use `reset_index(drop=True)` when the old labels have no meaning.

### Exercise

From the table `{"name": ["pen", "ink", "pad", "map"], "price": [2, 9, 4, 12], "stock": [0, 3, 8, 1]}`, select name and price of the products that are in stock and cost less than 10. Then give the name of the second row of the result.

### Solution

```python
import pandas as pd

goods = pd.DataFrame({
    "name": ["pen", "ink", "pad", "map"],
    "price": [2, 9, 4, 12],
    "stock": [0, 3, 8, 1],
})
cheap = goods.loc[(goods["stock"] > 0) & (goods["price"] < 10), ["name", "price"]]
print(cheap)
print(cheap.iloc[1]["name"])
```

Output:
```text
  name  price
1  ink      9
2  pad      4
pad
```

`iloc[1]` is the second row by position. Its label is 2, so `loc[1]` would give the first row of the result, ink.

### Key points

- `loc` works with labels and includes the end of a slice. `iloc` works with positions and excludes it.
- Filter with a mask, and combine masks with `&`, `|` and `~`, with brackets around each comparison.
- `isin`, `between` and `isna` replace long conditions.
- Labels survive filtering, so positions and labels differ afterwards.

### Questions

Question: What is the difference between loc and iloc?
Answer: `loc` selects by index label and column name, `iloc` by position from 0. A slice in `loc` includes its end, and a slice in `iloc` does not. After filtering or sorting, label and position of a row are usually different.

Question: Why does `df[df.a > 1 and df.b < 5]` fail?
Answer: `and` asks Python for one truth value of a whole column, which does not exist. I use `&` to compare row by row, with brackets around each comparison because `&` binds more tightly than `>`.

Question: What does `df["a"]` return, and what does `df[["a"]]` return?
Answer: The first returns a Series, the second a DataFrame with one column. Some functions need one of the two forms, for example a model that expects a table of features.

Question: How do you count the rows that satisfy a condition?
Answer: I sum the mask, for example `(df["age"] > 30).sum()`, because True counts as 1. The mean of the mask gives the share. There is no need to filter the table first.
