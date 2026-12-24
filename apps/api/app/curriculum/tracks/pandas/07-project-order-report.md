---
title: Project: a monthly order report
level: advanced
---

## Project: load the files and check them
A small shop sends you two exports every month: orders and products. They want a report: revenue by category, comparison with the month before, best products, and customers who came back. You will build it as a program that runs each month without you. So this lesson is about the least loved and most important part: not trusting the input.

### Plan

```text
orders.csv   ->  load and check  ->  clean table  ->  calculate  ->  report
products.csv ->  load and check  ->
```

Each arrow becomes a function: table in, table out. Functions can be tested with small tables, and a notebook full of loose cells cannot.

### Load

The orders file has these properties, found by looking at it: a semicolon as separator, decimal commas, dates as day.month.year, and test orders of the shop itself.

```python
from io import StringIO

import pandas as pd

ORDERS = """order_id;date;customer;sku;qty;price
1;03.02.2026;C1;T-01;2;4,50
2;10.02.2026;C2;I-07;1;12,00
2;10.02.2026;C2;I-07;1;12,00
3;02.03.2026;C1;T-01;3;4,50
4;05.03.2026;TEST;T-01;1;4,50
5;09.03.2026;C3;X-99;1;8,00
6;12.03.2026;C2;I-07;-1;12,00
"""


def load_orders(source):
    return pd.read_csv(
        source, sep=";", decimal=",",
        dtype={"order_id": "int64", "customer": "str", "sku": "str"},
        parse_dates=["date"], date_format="%d.%m.%Y",
    )


orders = load_orders(StringIO(ORDERS))
print(orders.dtypes)
print(len(orders), "rows from", orders["date"].min().date())
```

Output:
```text
order_id             int64
date        datetime64[us]
customer               str
sku                    str
qty                  int64
price              float64
dtype: object
7 rows from 2026-02-03
```

In the real program, `source` is a path. The function works with both, which makes testing easy.

### Check before you clean

Some problems must stop the program, because every number would be wrong. Others are normal and only need to be counted and reported. Decide this for each rule and write it down.

| Rule | If broken |
|---|---|
| all expected columns exist | stop |
| dates could be read | stop |
| the file covers the month of the report | stop |
| exact copies of rows | drop and count |
| orders of the test customer | drop and count |
| unknown product code | keep, category "unknown", count |
| negative quantity | keep, it is a return |

```python
import pandas as pd

NEEDED = ["order_id", "date", "customer", "sku", "qty", "price"]


def check(orders, month):
    problems = []
    missing = [name for name in NEEDED if name not in orders.columns]
    if missing:
        raise ValueError(f"missing columns: {missing}")
    if not pd.api.types.is_datetime64_any_dtype(orders["date"]):
        problems.append("dates could not be read")
    elif not (orders["date"].dt.to_period("M") == pd.Period(month)).any():
        problems.append(f"no orders in {month}")
    if (orders["price"] <= 0).any():
        problems.append("price of zero or below")
    if problems:
        raise ValueError("; ".join(problems))


bad = pd.DataFrame({
    "order_id": [1], "date": pd.to_datetime(["2026-02-03"]), "customer": ["C1"],
    "sku": ["T-01"], "qty": [1], "price": [0.0],
})
try:
    check(bad, "2026-03")
except ValueError as error:
    print("stopped:", error)
```

Output:
```text
stopped: no orders in 2026-03; price of zero or below
```

The function collects all problems and not only the first. So the person who repairs the file does it once.

### Clean and keep a log

```python
import pandas as pd


def clean(orders):
    log = {"rows read": len(orders)}
    result = orders.drop_duplicates()
    log["copies dropped"] = len(orders) - len(result)
    is_test = result["customer"] == "TEST"
    log["test orders dropped"] = int(is_test.sum())
    result = result[~is_test].assign(revenue=lambda d: d["qty"] * d["price"])
    log["returns"] = int((result["qty"] < 0).sum())
    log["rows kept"] = len(result)
    return result.reset_index(drop=True), log


orders = pd.DataFrame({
    "order_id": [1, 2, 2, 3, 4], "customer": ["C1", "C2", "C2", "TEST", "C2"],
    "qty": [2, 1, 1, 1, -1], "price": [4.5, 12.0, 12.0, 4.5, 12.0],
})
table, log = clean(orders)
print(table)
for name, count in log.items():
    print(f"{name}: {count}")
```

Output:
```text
   order_id customer  qty  price  revenue
0         1       C1    2    4.5      9.0
1         2       C2    1   12.0     12.0
2         4       C2   -1   12.0    -12.0
rows read: 5
copies dropped: 1
test orders dropped: 1
returns: 1
rows kept: 3
```

The log goes into the report. When somebody asks "why do you have 4 orders and the shop system 7?", the answer is already there. It is also an alarm: if one month suddenly drops 40 percent of the rows, something changed.

### Exercise

`order_id` 2 appears twice as an exact copy. In another month, `order_id` 9 appears twice with **different** quantities. Write a check that lists such ids. Test it with the ids `[1, 2, 2, 9, 9]` and quantities `[1, 3, 3, 1, 5]`.

### Solution

```python
import pandas as pd

orders = pd.DataFrame({"order_id": [1, 2, 2, 9, 9], "qty": [1, 3, 3, 1, 5]})
once = orders.drop_duplicates()
conflict = once.loc[once["order_id"].duplicated(keep=False), "order_id"].unique()
print("conflicting ids:", conflict.tolist())
```

Output:
```text
conflicting ids: [9]
```

First remove the exact copies. What is still repeated afterwards is a real conflict, unless one order may have several lines. So ask the shop what one row means.

### Key points

- Split the program into functions that take and return tables.
- State separator, decimal sign, types and date format in one loading function.
- Decide for each rule whether it stops the program or is only counted.
- Collect all problems in one message.
- Keep a log of dropped rows and show it in the report.

### Questions

Question: How do you validate input data in a pandas job?
Answer: Right after loading I check columns, types, date range, key uniqueness and allowed values. Problems that make every number wrong stop the job with a clear message. Harmless ones are counted and shown in a log.

Question: Why write functions and not one long notebook?
Answer: A function with a table as input and output can be tested with a few rows, reused next month and read on its own. In a notebook, cells depend on the order in which they were run, and hidden state leads to results that nobody can repeat.

Question: Should a data job repair bad values silently?
Answer: No. It may apply agreed rules, but it must count what it changed or dropped and report it. Otherwise a new error in the source stays unnoticed and the numbers slowly become wrong.

## Project: calculate the numbers
The table is clean. Now come the numbers of the report. Each needs an exact definition first, because "revenue" and "customers who came back" mean different things to different people.

### Definitions

- **Revenue**: quantity times price, returns subtracted, without shipping.
- **Month**: the calendar month of the order date.
- **Change**: this month compared with the one before, in percent of the one before.
- **Returning customer**: ordered this month and also in any earlier month.

### Join the products

```python
import pandas as pd


def add_category(orders, products):
    result = orders.merge(products, on="sku", how="left", validate="many_to_one")
    assert len(result) == len(orders)
    result["category"] = result["category"].fillna("unknown")
    return result


orders = pd.DataFrame({
    "sku": ["T-01", "I-07", "X-99"], "revenue": [9.0, 12.0, 8.0]
})
products = pd.DataFrame({"sku": ["T-01", "I-07"], "category": ["tea", "ink"]})
print(add_category(orders, products))
```

Output:
```text
    sku  revenue category
0  T-01      9.0      tea
1  I-07     12.0      ink
2  X-99      8.0  unknown
```

`how="left"` keeps orders with an unknown code. `validate` stops the program if the product list has a code twice, which would double revenue. The category "unknown" is shown in the report, so somebody will ask and repair the product list.

### Revenue by category with the change

```python
import pandas as pd


def by_category(orders, month):
    now = pd.Period(month)
    table = (
        orders.assign(month=orders["date"].dt.to_period("M"))
        .pivot_table(index="category", columns="month", values="revenue",
                     aggfunc="sum", fill_value=0)
        .reindex(columns=[now - 1, now], fill_value=0)
    )
    table.columns = ["before", "now"]
    change = table["now"] / table["before"] - 1
    table["change"] = change.where(table["before"] > 0)
    return table.sort_values("now", ascending=False)


orders = pd.DataFrame({
    "date": pd.to_datetime(
        ["2026-02-03", "2026-02-10", "2026-03-02", "2026-03-09", "2026-03-12"]
    ),
    "category": ["tea", "ink", "tea", "pad", "tea"],
    "revenue": [10.0, 40.0, 25.0, 8.0, 5.0],
})
print(by_category(orders, "2026-03").round(2))
```

Output:
```text
          before   now  change
category
tea         10.0  30.0     2.0
pad          0.0   8.0     NaN
ink         40.0   0.0    -1.0
```

- `pd.Period("2026-03") - 1` is February, also over the change of the year.
- `reindex` makes sure that both months exist, even if one had no orders at all.
- For a category that is new this month, a change in percent has no meaning. `where` leaves a gap there and avoids `inf`.

### Best products with ties

```python
import pandas as pd


def top_products(orders, count):
    total = orders.groupby("sku", as_index=False)["revenue"].sum()
    place = total["revenue"].rank(ascending=False, method="min")
    total["place"] = place.astype(int)
    return total[total["place"] <= count].sort_values(["place", "sku"])


orders = pd.DataFrame({
    "sku": ["a", "b", "c", "a", "d"], "revenue": [5.0, 9.0, 9.0, 1.0, 2.0]
})
print(top_products(orders, 2).to_string(index=False))
```

Output:
```text
sku  revenue  place
  b      9.0      1
  c      9.0      1
```

Products b and c share the first place. The next would be third, so the list for the top two has just these. Sorting by `sku` as the second key makes the output the same in each run.

### Returning customers

```python
import pandas as pd


def returning(orders, month):
    now = pd.Period(month)
    period = orders["date"].dt.to_period("M")
    current = set(orders.loc[period == now, "customer"])
    earlier = set(orders.loc[period < now, "customer"])
    both = current & earlier
    return {
        "customers": len(current),
        "returning": len(both),
        "share": round(len(both) / len(current), 2) if current else None,
    }


orders = pd.DataFrame({
    "date": pd.to_datetime(
        ["2026-02-03", "2026-02-10", "2026-03-02", "2026-03-09"]
    ),
    "customer": ["C1", "C2", "C1", "C3"],
})
print(returning(orders, "2026-03"))
```

Output:
```text
{'customers': 2, 'returning': 1, 'share': 0.5}
```

Not everything has to be a DataFrame trick. Two sets say exactly what the definition says, and the case of an empty month is handled.

This number depends on how far back the data goes. If the file starts in February, a customer from last year looks new. Say so in the report.

### Check the numbers against each other

The revenue by category must sum to the total revenue. If it does not, rows were lost, for example by a missing category in a groupby. Put such checks into the program:

```python
import pandas as pd

orders = pd.DataFrame({
    "category": ["tea", None, "ink"], "revenue": [5.0, 3.0, 2.0]
})
total = orders["revenue"].sum()
parts = orders.groupby("category")["revenue"].sum().sum()
print("total", total, "parts", parts, "agree", abs(total - parts) < 0.005)
```

Output:
```text
total 10.0 parts 7.0 agree False
```

Here the check fails and finds the row without a category. Compare with a tolerance and not with `==`, because sums of decimal numbers have tiny rounding errors.

### Exercise

Write `new_per_month(orders)` that returns, for each month, how many customers ordered for the first time. Test it with the last `orders` table.

### Solution

```python
import pandas as pd


def new_per_month(orders):
    first = orders.groupby("customer")["date"].min().dt.to_period("M")
    return first.value_counts().sort_index()


orders = pd.DataFrame({
    "date": pd.to_datetime(
        ["2026-02-03", "2026-02-10", "2026-03-02", "2026-03-09"]
    ),
    "customer": ["C1", "C2", "C1", "C3"],
})
print(new_per_month(orders))
```

Output:
```text
date
2026-02    2
2026-03    1
Freq: M, Name: count, dtype: int64
```

The first order of each customer is the minimum date. After that it is only counting.

### Key points

- Write down the definition of each number before you code it.
- Join with `how="left"` and `validate`, and show unknown codes.
- Use periods for months, `reindex` for months without rows, and leave a gap where a percentage has no meaning.
- Decide about ties and make the order of the output stable.
- Check that parts add up to the total, with a tolerance.

### Questions

Question: How do you compare this month with the previous one per category when a category is new?
Answer: I pivot to one column per month, fill missing sums with zero and compute the change only where the earlier value is above zero. For new categories I show a gap or the word "new", since a percentage of zero has no meaning.

Question: How do you make sure that a join did not change the total revenue?
Answer: I use a left join with `validate="many_to_one"`, and compare the number of rows and the sum before and after. If they differ, the program stops.

Question: Why compare floating point sums with a tolerance?
Answer: Decimal fractions are not stored exactly, so the same values added in another order can differ in the last digits. I test whether the difference is smaller than, for example, half a cent.

## Project: test it, run it and hand it over
The functions work on your screen today. In April somebody else will run them with a new file. This lesson adds tests, a command to start the report and the small things that make a job reliable.

### Test with tiny tables

Good tests use tables that you can check in your head. pandas has functions that compare tables and explain the difference.

```python
import pandas as pd
from pandas.testing import assert_frame_equal


def total_by_shop(orders):
    return orders.groupby("shop", as_index=False, dropna=False)["sum"].sum()


def test_adds_up_and_keeps_missing_shop():
    orders = pd.DataFrame({"shop": ["a", "a", None], "sum": [1.0, 2.0, 5.0]})
    expected = pd.DataFrame({"shop": ["a", None], "sum": [3.0, 5.0]})
    assert_frame_equal(total_by_shop(orders), expected)


def test_empty_input():
    empty = pd.DataFrame({"shop": ["a"], "sum": [1.0]}).head(0)
    assert len(total_by_shop(empty)) == 0


test_adds_up_and_keeps_missing_shop()
test_empty_input()
print("both tests pass")
```

Output:
```text
both tests pass
```

In a project, the tests live in files named `test_*.py`, and the program `pytest` finds and runs them. `assert_frame_equal` compares values, types, index and column order, with a small tolerance for decimal numbers. If the order of the rows does not matter, sort both tables first.

Write tests for what goes wrong in life: an empty file, a missing value in a key, a repeated key, one row only, a month without orders, a tie.

### Read a failure

```python
import pandas as pd
from pandas.testing import assert_series_equal

got = pd.Series([1, 2, 4], name="n")
want = pd.Series([1, 2, 3], name="n")
try:
    assert_series_equal(got, want)
except AssertionError as error:
    print(error)
```

Output:
```text
Series are different

Series values are different (33.33333 %)
[index]: [0, 1, 2]
[left]:  [1, 2, 4]
[right]: [1, 2, 3]
```

The message shows the share of different values and both sides. When the values look the same and the test still fails, compare the types: `int64` against `float64` is the usual reason.

### Chain with pipe

`pipe` passes the table to your own function, so your steps read from top to bottom like the plan.

```python
import pandas as pd


def drop_test(data):
    return data[data["customer"] != "TEST"]


def add_revenue(data):
    return data.assign(revenue=data["qty"] * data["price"])


def at_least(data, limit):
    return data[data["revenue"] >= limit]


raw = pd.DataFrame({
    "customer": ["C1", "TEST", "C2"], "qty": [2, 1, 1], "price": [4.5, 9.0, 3.0]
})
result = raw.pipe(drop_test).pipe(add_revenue).pipe(at_least, limit=5)
print(result)
```

Output:
```text
  customer  qty  price  revenue
0       C1    2    4.5      9.0
```

To look into a chain while you search for an error, add a step that prints the shape and returns the table unchanged: `.pipe(lambda d: (print(d.shape), d)[1])`.

### A command to run it

```python
import argparse
from pathlib import Path


def parse(arguments):
    parser = argparse.ArgumentParser(description="Monthly order report")
    parser.add_argument("orders", type=Path)
    parser.add_argument("products", type=Path)
    parser.add_argument("--month", required=True, help="for example 2026-03")
    parser.add_argument("--out", type=Path, default=Path("report"))
    return parser.parse_args(arguments)


options = parse(["orders.csv", "products.csv", "--month", "2026-03"])
print(options.month, options.out)
```

Output:
```text
2026-03 report
```

The month is an argument and not "today minus one month" hidden in the code. So you can run the report again for an old month and get the same result.

### Reliable output

- Write to a temporary name first and rename the file at the end. Then nobody reads a half-written report.
- Never write into the folder of the input, and never change the input files.
- Put the month into the name of the output, so that a second run replaces the same file and does not append to it.
- Print the log of dropped rows, and return an exit code other than 0 when a check fails, so that a scheduler notices.
- Fix the versions of pandas and of the other packages in `requirements.txt`, and read the release notes before you update. pandas 3 changed the text type and the copy behavior, for example.

### Hand it over

A README with ten lines is enough: what the report shows, how to run it, where the input comes from, the definitions, and whom to ask. The definitions matter most, because that is where the questions come from.

### Exercise

Write a test for this function and find the error in it: `def share(data): return data.assign(share=data["x"] / data["x"].sum())`. Think about a table in which all values of `x` are zero.

### Solution

```python
import pandas as pd


def share(data):
    total = data["x"].sum()
    parts = data["x"] / total if total else 0.0
    return data.assign(share=parts)


assert share(pd.DataFrame({"x": [1, 3]}))["share"].tolist() == [0.25, 0.75]
print(share(pd.DataFrame({"x": [0, 0]})))
```

Output:
```text
   x  share
0  0    0.0
1  0    0.0
```

The first version divides zero by zero, which gives gaps without any error. They would travel into the report. Whether 0 or a gap is right for an empty total is a decision that belongs into the definitions.

### Key points

- Test functions with tiny tables, and above all the edge cases.
- `assert_frame_equal` checks values, types, index and order.
- `pipe` lets you chain your own functions in reading order.
- Pass the month as an argument, so that old reports can be repeated.
- Write output safely, log what was dropped, and fail with an exit code.

### Questions

Question: How do you test pandas code?
Answer: I put the logic into functions that take and return tables, and call them with small tables whose result I know. I compare with `pandas.testing.assert_frame_equal`. I cover empty input, missing keys, duplicates and ties, because real data contains all of these.

Question: assert_frame_equal fails although both tables print the same. What do you check?
Answer: The types of the columns, such as int64 and float64, the index labels, the order of rows and columns, and names. Printing hides these. I compare `dtypes` and `index` of both.

Question: What makes a data job safe to run twice?
Answer: The same input and arguments give the same output, and the output replaces the old one and is not appended. The month is an argument, input files are not changed, and the result is written under a temporary name and then renamed.
