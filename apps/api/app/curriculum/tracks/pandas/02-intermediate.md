---
title: Going further
level: intermediate
---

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

### Key points

- Use transform when you need a group value next to every original row, such as each sale's share of its shop's total.

### Questions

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

### Key points

- The key is not unique in the right table, so each left row was copied once per match.

### Questions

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

### Key points

- Not before you look at the duplicates.

### Questions

Question: pivot raises an error about duplicate entries, and pivot_table works. Should you just switch?
Answer: Not before you look at the duplicates. pivot_table averages them by default, which can hide a data error. Find out why two rows share a cell, then pick a function such as sum on purpose if combining is right.
