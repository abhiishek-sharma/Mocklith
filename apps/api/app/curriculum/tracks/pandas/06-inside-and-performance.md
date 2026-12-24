---
title: Inside pandas, speed and large data
level: advanced
---

## How pandas stores data and what copy on write means
Why is one line a thousand times slower than another that does the same? Why does changing one table never change another in pandas 3, although no copy was made? Both answers lie in how a DataFrame is stored.

### Columns, arrays and blocks

A DataFrame is not a list of rows. It is a set of **arrays**, one for each column or for a group of columns of the same type. A column of numbers is a NumPy array: the values lie next to each other in memory, without a Python object for each.

- Reading a **column** is cheap: the values are already together.
- Reading a **row** is expensive: pandas must collect one value from each array and build a new Series. If the columns have different types, the row becomes an `object` Series.

Inside, columns with the same NumPy type may share one two-dimensional array, called a **block**. That makes sums over many number columns fast. If you add a hundred columns one by one, you get a hundred blocks, and pandas shows a `PerformanceWarning`. Build the columns in a dictionary and add them with one `concat`.

Text in pandas 3 has the type `str`. If `pyarrow` is installed, the characters of all rows lie together in Arrow format, which is compact and fast. Without it, the column holds references to separate Python strings, and text work is much slower.

### Copy on write

```python
import numpy as np
import pandas as pd

table = pd.DataFrame({"price": [1.0, 2.0, 3.0], "qty": [4, 5, 6]})
part = table[["price", "qty"]]


def shares(column):
    return np.shares_memory(part[column].to_numpy(), table[column].to_numpy())


print("before a change:", shares("price"), shares("qty"))
part.loc[0, "price"] = 99.0
print("after a change:", shares("price"), shares("qty"))
print("original:", table["price"].tolist())
```

Output:
```text
before a change: True True
after a change: False True
original: [1.0, 2.0, 3.0]
```

Selecting columns did not copy the numbers. Both tables look at the same memory. Only when you write to `part` does pandas copy the array that you change, here the price. The quantities are still shared. This is **copy on write**, the rule since pandas 3.

For you it means:

1. Every result **behaves** like a copy. A change in one object never shows up in another.
2. Real copying waits until it is needed. So chains of methods are cheaper than before.
3. **Chained assignment never works**, because the first step gives a new object.

### What you no longer need

In older versions, a selection was sometimes a view and sometimes a copy. People wrote `.copy()` everywhere out of fear, and got the famous `SettingWithCopyWarning`. In pandas 3 that warning is gone. `.copy()` for protection is not needed any more. It is still useful in one case: when you keep a small part of a huge table, and the whole large array would stay in memory.

```python
import pandas as pd

table = pd.DataFrame({"x": [1, 2, 3], "y": [10, 20, 30]})


def add_column(data):
    data = data.assign(z=data["x"] * 2)
    data.loc[data["x"] == 1, "y"] = 0
    return data


result = add_column(table)
print(result.to_dict("list"))
print(table.to_dict("list"))

column = table["y"]
column.iloc[0] = -1
print("table:", table["y"].tolist(), "column:", column.tolist())
```

Output:
```text
{'x': [1, 2, 3], 'y': [0, 20, 30], 'z': [2, 4, 6]}
{'x': [1, 2, 3], 'y': [10, 20, 30]}
table: [10, 20, 30] column: [-1, 20, 30]
```

`assign` returned a new object, so writing into it does not touch the caller's table. The last lines show that even a single column taken out of the table is independent. In old versions, the table could have changed.

One exception remains: `data["new"] = 1` inside a function changes the object that the caller passed, because no new object was made. Start the function with `data = data.assign(...)` or `data = data.copy()`, or say clearly that it changes its input.

### Arrays you get out are read-only

`table["x"].to_numpy()` returns the array without a copy, and marks it as read-only. Writing to it raises "assignment destination is read-only". If you need to change it, ask for your own array with `to_numpy(copy=True)`.

### Exercise

Predict the output, then check it: `a = pd.DataFrame({"v": [1, 2]})`, `b = a`, `c = a[["v"]]`. Then `a.loc[0, "v"] = 9`. What do `b` and `c` show?

### Solution

```python
import pandas as pd

a = pd.DataFrame({"v": [1, 2]})
b = a
c = a[["v"]]
a.loc[0, "v"] = 9
print("b", b["v"].tolist(), "c", c["v"].tolist())
```

Output:
```text
b [9, 2] c [1, 2]
```

`b = a` is a second name for the same object, as everywhere in Python, so it shows the change. `c` is another object, and copy on write protects it.

### Key points

- Data is stored by column in arrays, so column work is fast and row work is slow.
- Selections share memory until somebody writes, and then only the changed part is copied.
- Every result behaves like a copy, so chained assignment never changes the original.
- `b = a` is still the same object, and `data["new"] = ...` in a function changes the caller's table.

### Questions

Question: Explain copy on write in pandas 3.
Answer: Every object derived from another behaves like an independent copy. Internally both share the same memory until one of them is modified, and only then the affected array is copied. So changes never leak between objects, and unnecessary copies are avoided.

Question: Why is iterating over rows slow in pandas?
Answer: The data is stored by column. For each row, pandas must collect one value from every column, find a common type and build a new Series object. Column operations run in compiled code over arrays that lie together in memory.

Question: What is SettingWithCopyWarning, and where did it go?
Answer: In older versions a selection could be a view or a copy, and the warning said that an assignment might not reach the original. With copy on write the answer is always the same: it does not. So pandas 3 removed it, and chained assignment gets its own warning.

Question: A function gets a DataFrame and adds a column with `df["x"] = 1`. Does the caller see it?
Answer: Yes. The function works on the same object, and adding a column changes it. I use `assign`, which returns a new table, or copy at the start, and return the result.

## Write fast pandas code
A script takes 20 minutes, and most of it is one loop over rows. With pandas, you rarely need a faster computer. You need to ask for the work in a form that compiled code can do. This lesson shows the patterns, from slow to fast.

### The same task in four ways

| Way | What happens | Time for 20,000 rows, roughly |
|---|---|---|
| `iterrows()` | a new Series for each row | 400 ms |
| `apply(f, axis=1)` | a Series per row, a Python call each | 150 ms |
| `itertuples()` | a light tuple for each row | 15 ms |
| `df["price"] * df["qty"]` | one compiled loop over two arrays | below 1 ms |

The exact numbers depend on the computer. The order does not. The last form is called **vectorized**.

### Replace typical loops

| Loop does | Write |
|---|---|
| `if` with two results | `np.where(mask, a, b)` |
| `if`, `elif`, `else` | `np.select([m1, m2], [a, b], default=c)` |
| look up in a dictionary | `s.map(mapping)` |
| compare with the row before | `s.shift()`, `s.diff()` |
| running total | `s.cumsum()` |
| sum by key | `groupby("key")["x"].sum()` |
| join two tables | `merge` |
| text checks | `s.str.startswith("x")` |

Here is a rule with four cases as one expression. We test that both versions agree.

```python
import numpy as np
import pandas as pd

rng = np.random.default_rng(0)
orders = pd.DataFrame({
    "total": rng.integers(5, 200, 1000),
    "country": rng.choice(["IN", "NO", "PE"], 1000),
    "vip": rng.random(1000) < 0.1,
})


def shipping(row):
    if row["vip"]:
        return 0
    if row["total"] > 100:
        return 2
    return {"IN": 3, "NO": 9}.get(row["country"], 12)


slow = orders.apply(shipping, axis=1)
base = orders["country"].map({"IN": 3, "NO": 9}).fillna(12)
fast = np.select([orders["vip"], orders["total"] > 100], [0, 2], default=base)
print("same:", bool((slow == fast).all()), "sum:", int(fast.sum()))
```

Output:
```text
same: True sum: 4255
```

`np.select` checks the conditions in order, like `if` and `elif`. All branches are calculated for all rows, and then the right one is taken. So a branch must not fail for rows to which it does not apply, for example by a division by zero.

### When a loop is needed

Some rules depend on the **result** of the row before: a balance that never falls below zero, or a state machine. Then there may be no vectorized form. Take the arrays out, loop over plain Python lists, and put the result back.

```python
import pandas as pd

moves = pd.Series([50, -80, 30, -10, -40])
balance, result = 0, []
for amount in moves.tolist():
    balance = max(0, balance + amount)
    result.append(balance)
print(pd.DataFrame({"move": moves, "balance": result}).T)
```

Output:
```text
          0   1   2   3   4
move     50 -80  30 -10 -40
balance  50   0  30  20   0
```

`tolist()` gives plain numbers, and a loop over them is much faster than a loop over the table. For millions of rows, compile the loop with a tool such as Numba.

### Measure

In a notebook, `%timeit expression` runs a line many times. In a script, use `time.perf_counter()` before and after. For a whole program, `python -m cProfile -s cumtime script.py` shows which function takes the time. Test with realistic sizes. On 100 rows everything is fast, and vectorized code can even be slower, because each pandas call has a fixed cost of some dozens of microseconds. That is also why calling `df.loc[i, "x"]` in a loop over a million rows takes so long: it is a million calls.

### Other gains

- **Filter early.** Drop rows and columns before a merge or a sort.
- **Do not repeat work.** Compute a mask or a group once and use it several times.
- **Use built-in names** in groupby: `"sum"`, not `lambda s: s.sum()`.
- **Categories** as group keys are faster than long texts.
- **Concat once**, not in the loop.
- **Sorted index** for many lookups by range.
- `pyarrow` makes text columns and Parquet files much faster.

`df.eval("a + b * c")` can save memory for large tables if the package `numexpr` is installed. For small ones it is slower.

### Exercise

This loop computes a price with discount: for each row, 20 percent off if `qty >= 10`, else 5 percent off if `member` is true, else no discount. Write it without a loop for `qty` `[12, 3, 5]`, `member` `[False, True, False]`, `price` `[10.0, 10.0, 10.0]`.

### Solution

```python
import numpy as np
import pandas as pd

orders = pd.DataFrame({
    "qty": [12, 3, 5], "member": [False, True, False], "price": [10.0, 10.0, 10.0]
})
rate = np.select([orders["qty"] >= 10, orders["member"]], [0.20, 0.05], default=0.0)
orders["final"] = orders["price"] * (1 - rate)
print(orders["final"].tolist())
```

Output:
```text
[8.0, 9.5, 10.0]
```

Compute the rate first and apply it once. That is shorter than writing the price formula in each branch, and easier to test.

### Key points

- Column expressions run in compiled code, row loops pay for Python objects at each row.
- `np.select`, `map`, `shift`, `cumsum`, `groupby` and `merge` replace most loops.
- If the next row needs the last result, loop over lists or arrays, not over the table.
- Measure with realistic sizes before and after a change.
- Filter early, and do not repeat work.

### Questions

Question: Why is apply with axis=1 slow, and what do you use instead?
Answer: It builds a Series for every row and calls a Python function on it. I write the calculation as column expressions with `np.where`, `np.select`, `map` or a merge, which run as one compiled loop.

Question: When is a Python loop over rows acceptable?
Answer: For small tables, for actions such as sending a request per row, and when each result depends on the previous one. Then I use `itertuples` or lists taken from the columns, not `iterrows`.

Question: How do you find out why a pandas script is slow?
Answer: I profile it with cProfile or time the steps on realistic data. Usually one step dominates: a row-wise apply, a concat in a loop, a merge that multiplies rows or parsing a CSV. I fix this one first and measure again.

Question: What does iterrows do to the types of the values?
Answer: It returns each row as a Series with one common type. Integers next to floats become floats, and mixed rows become object. So besides being slow it can change values, for example 3 into 3.0.

## Make tables smaller in memory
Your computer has 16 GB of memory, the CSV has 4 GB, and pandas stops with a `MemoryError`. A table often needs several times the size of its file, and many operations need room for the result as well. Before you buy memory, make the table smaller. A factor of five is common.

### Measure

```python
import numpy as np
import pandas as pd

rng = np.random.default_rng(0)
n = 100_000
data = pd.DataFrame({
    "id": np.arange(n),
    "age": rng.integers(18, 90, n),
    "city": rng.choice(["Pune central", "Oslo harbor", "Lima south"], n),
    "score": rng.random(n),
    "active": rng.choice(["yes", "no"], n),
})
before = data.memory_usage(deep=True).sum()

small = data.astype({
    "id": "int32", "age": "int8", "city": "category", "score": "float32"
})
small["active"] = data["active"] == "yes"
after = small.memory_usage(deep=True).sum()
print(small.dtypes.astype(str).tolist())
print("less than a fifth:", after < before / 5)
print("bytes per row now:", round(after / n))
```

Output:
```text
['int32', 'int8', 'category', 'float32', 'bool']
less than a fifth: True
bytes per row now: 11
```

`deep=True` also counts the text itself. Without it, a text column can look much smaller than it is.

### What each type costs per value

| Type | Bytes | Range or use |
|---|---|---|
| `int64`, `float64`, dates | 8 | the default |
| `int32`, `float32` | 4 | up to about 2 billion; about 7 digits |
| `int16` | 2 | -32,768 to 32,767 |
| `int8`, `bool` | 1 | -128 to 127; True or False |
| `category` | 1 to 4 | plus each different value once |
| text without `pyarrow` | 50 and more | a Python object for each value |

`pd.to_numeric(s, downcast="integer")` finds the smallest type that fits today's values. Be careful with it in a daily job: tomorrow's value may not fit, and types change between runs. Fixed types that you chose from the meaning of the column are better.

### The price of small types

```python
import numpy as np
import pandas as pd

votes = pd.Series([100, 100], dtype="int8")
print("adding columns wraps around:", (votes + votes).tolist())
print("sum uses a larger type:", votes.sum())
big = pd.Series([16_777_216.0, 16_777_217.0], dtype="float32")
print("float32 loses digits:", big.tolist())
```

Output:
```text
adding columns wraps around: [-56, -56]
sum uses a larger type: 200
float32 loses digits: [16777216.0, 16777216.0]
```

Adding two `int8` columns stays `int8`, so 200 becomes a negative number without any error. `sum()` calculates in `int64` and is right. And `float32` cannot tell large whole numbers apart. So keep ids and money in the large types, and use small ones for things such as age, month or a rating.

### Save while reading

Changing types afterwards is too late if the load already fails. State everything when you read:

```python
from io import StringIO

import pandas as pd

text = "id,city,age,note\n1,Pune,31,x\n2,Oslo,45,y\n3,Pune,28,z\n"
people = pd.read_csv(
    StringIO(text),
    usecols=["city", "age"],
    dtype={"city": "category", "age": "int16"},
)
print(people.dtypes.astype(str).to_dict())
print(people["city"].cat.categories.tolist())
```

Output:
```text
{'city': 'category', 'age': 'int16'}
['Oslo', 'Pune']
```

Dropping columns that you do not need is the largest and simplest gain. To choose types for a huge file, read the first 10,000 rows with `nrows`, look, and write the dictionary of types by hand.

### Peaks

The table fits, but the merge fails. Operations need memory for input and output at the same time, and sorting or merging needs extra space. A rule of thumb is to have five times the size of the table free. To lower the peak:

- select columns before the merge
- work month by month and store partial results
- delete large tables that you no longer need with `del`, and do not keep them alive under other names or in notebook outputs
- write `df = df[df["year"] == 2026].copy()` if you keep a small part, so that the large array can be freed

> In a notebook, `Out[5]` and names from old cells keep tables alive. Restart the kernel now and then, and run from the top.

### Sparse data

If nearly all values are zero, `pd.SparseDtype("float64", 0)` stores only the others. It is useful for wide tables of indicators that go to a model. For normal analysis it is rarely worth the trouble.

### Exercise

A table has 50 million rows with the columns `user_id` (up to 3 million), `day` (a date), `country` (60 values) and `amount` (money in cents, up to 100,000 cents). Choose the types and estimate the memory. Compare with the defaults if the country is text of about 50 bytes.

### Solution

```python
rows = 50_000_000
default = 8 + 8 + 50 + 8
chosen = 4 + 8 + 1 + 4
print("default GB:", rows * default / 1e9)
print("chosen GB:", rows * chosen / 1e9)
```

Output:
```text
default GB: 3.7
chosen GB: 0.85
```

`int32` holds the user ids and the cents. The country becomes a category with one byte for each row, because 60 values fit into `int8` codes. The date stays at 8 bytes. When you sum the amounts, pandas uses `int64`, so there is no overflow.

### Key points

- Measure with `memory_usage(deep=True)`.
- Load only the columns you need, with types stated in `read_csv`.
- Use `category` for repeated texts and small number types where the range is known.
- Small types overflow silently in column arithmetic.
- Operations need free memory of several times the table size.

### Questions

Question: How do you reduce the memory of a DataFrame?
Answer: I drop unneeded columns, turn repeated texts into categories, and choose smaller number types where I know the range. I state this already in `read_csv` with `usecols` and `dtype`. Then I compare `memory_usage(deep=True)` before and after.

Question: What can go wrong with int8 or float32?
Answer: Arithmetic between small integer columns wraps around without an error when the result is too large. `float32` has only about seven digits, so large ids and sums of money lose precision. I use them only for values with a small known range.

Question: Why does a merge fail with a MemoryError although both tables fit?
Answer: Inputs, result and temporary structures must exist at the same time. The result can also be much larger if the key repeats on both sides. I reduce columns, check the key for duplicates and process parts, for example by month.

Question: Why does deleting a table with del not always free memory?
Answer: `del` removes only a name. If another name, a notebook output or a small selection that shares the memory still refers to the data, it stays. I remove these references too, and copy small parts that I keep.

## Data larger than memory
The log has 200 GB. No choice of types will make that fit. Now you need another way of working: look at one part at a time, or let another program do the heavy part. This lesson shows when each way is right.

### In chunks

`read_csv(..., chunksize=n)` gives you the file in pieces, each a normal DataFrame. Reduce each piece to something small, keep that, and combine at the end.

```python
from io import StringIO

import pandas as pd

lines = ["shop,amount"] + [f"{'abc'[i % 3]},{i}" for i in range(1000)]
source = StringIO("\n".join(lines))

parts = []
for chunk in pd.read_csv(source, chunksize=300):
    part = chunk.groupby("shop")["amount"].agg(["sum", "count", "max"])
    parts.append(part)
combined = pd.concat(parts).groupby(level=0).agg(
    {"sum": "sum", "count": "sum", "max": "max"}
)
combined["mean"] = combined["sum"] / combined["count"]
print("parts:", len(parts))
print(combined)
```

Output:
```text
parts: 4
         sum  count  max   mean
shop
a     166833    334  999  499.5
b     166167    333  997  499.0
c     166500    333  998  500.0
```

There are two steps: aggregate each chunk, then aggregate the aggregates. This works only for some measures.

| Measure | Combine from chunks? | How |
|---|---|---|
| sum, count, min, max | yes | sum of sums, largest of largest |
| mean | yes | sum of sums divided by sum of counts, never a mean of means |
| variance | yes | from count, sum and sum of squares |
| number of different values | only with the values | keep a set, or an approximate sketch |
| median, percentiles | no | needs all values, or an approximation |

The table of keys must fit in memory. With 100 million users, even the reduced table is too large.

### Split the work by key or time

If a job needs all rows of a user together, chunks of a file do not help, because a user can appear in several. First split the data into files by a rule, for example the last digit of the user id or the month, and process each file alone. With Parquet, `to_parquet(folder, partition_cols=["month"])` writes one folder per month. Reading then loads only the parts that a filter needs.

### Use a better engine

| Tool | Good for |
|---|---|
| A database with SQL | data that is already there, many users, small results |
| DuckDB | SQL on Parquet and CSV files on one machine, larger than memory |
| Polars | fast tables on one machine, uses all cores, plans the whole query |
| Dask | pandas-like code on many parts or machines |
| Spark | very large data on a cluster |

In 2026, one good machine with DuckDB or Polars handles some hundred gigabytes. A cluster is only worth its complexity above that, or when the data already lives there. A common pattern is: filter and aggregate with SQL in the engine, and take the small result into pandas for the last steps, charts and models.

```python
import sqlite3

import pandas as pd

db = sqlite3.connect(":memory:")
source = pd.DataFrame({"shop": list("abc") * 4, "amount": range(12)})
for start in range(0, len(source), 5):
    source.iloc[start:start + 5].to_sql("log", db, index=False, if_exists="append")

query = "SELECT shop, SUM(amount) AS total, COUNT(*) AS n FROM log GROUP BY shop"
print(pd.read_sql(query, db))
db.close()
```

Output:
```text
  shop  total  n
0    a     18  4
1    b     22  4
2    c     26  4
```

The loop loads the data in parts, so it never needs the whole table in memory. SQLite is part of Python, and it is good enough for some gigabytes.

### How these engines differ from pandas

pandas works **eagerly**: each line runs at once, on one core for most operations, and all data is in memory. Polars in lazy mode, DuckDB and Spark collect the whole query first, then **optimize** it. They read only the needed columns, push filters down to the file, and use all cores. So a query that filters at the end can still be fast there. In pandas you must write the good order yourself.

### Decide

1. Do I need all rows? A sample of one percent answers many questions.
2. Do I need all columns? Convert to Parquet once, and read three of forty columns.
3. Does the reduced table fit? Then chunks or SQL plus pandas are enough.
4. Is it a daily job on hundreds of gigabytes? Then use an engine made for it.

> A sample of the **first** million rows is not a random sample. Files are sorted by time or id. Sample by a rule, such as every row whose id ends in 7.

### Exercise

Two chunks have these results for one shop: chunk 1 has 100 rows with a mean of 20, chunk 2 has 300 rows with a mean of 40. Compute the mean of all rows. What would the mean of means say? What could you do for the median?

### Solution

```python
counts, means = [100, 300], [20, 40]
total = sum(c * m for c, m in zip(counts, means))
print("right:", total / sum(counts), "wrong:", sum(means) / 2)
```

Output:
```text
right: 35.0 wrong: 30.0
```

For the median you cannot use the medians of the parts. Either load only this one column, which may fit, or count values in fixed ranges in each chunk and add up the counts. The total counts tell you in which range the median lies.

### Key points

- Process chunks, reduce each to a small table and combine the small tables.
- Sums and counts can be combined. Means need both, and medians cannot be combined.
- Split by key first when all rows of a key are needed together.
- Let a database, DuckDB or Polars filter and aggregate, and use pandas for the small result.
- Ask first whether a proper sample is enough.

### Questions

Question: How do you compute the mean per group of a 100 GB CSV with pandas?
Answer: I read it in chunks with only the needed columns, compute sum and count per group for each chunk, then add these up and divide. Averaging the means of the chunks would be wrong. If I need it again, I convert the file to Parquet or use DuckDB.

Question: Why can you not combine medians from chunks?
Answer: The median depends on the order of all values together. The medians of the parts do not contain enough information. I load only that column, or use counts in ranges or a sketch for an approximate answer.

Question: When do you move from pandas to Polars, DuckDB or Spark?
Answer: When the data or its intermediate results no longer fit in memory, or when jobs take too long although the code is vectorized. DuckDB and Polars solve most cases on one machine. I take Spark when data lives on a cluster or one machine is not enough.

Question: What is the difference between eager and lazy execution?
Answer: Eager code runs every step at once, as pandas does. Lazy engines collect the steps and optimize them before running, for example by reading only needed columns and filtering early. That saves time and memory, but errors appear only when the query runs.
