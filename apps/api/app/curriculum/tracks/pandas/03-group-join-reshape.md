---
title: Group, join and reshape
level: intermediate
---

## How groupby works and how to summarize
"Total sales for each shop." "Mean age by city." The words "for each" and "by" mean the same thing: split the rows into groups, calculate something for each group, and put the results together. In pandas this is **groupby**, and it is the operation that you will use most.

### Split, apply, combine

```python
import pandas as pd

sales = pd.DataFrame({
    "shop": ["a", "b", "a", "b", "a"],
    "item": ["tea", "tea", "ink", "ink", "tea"],
    "qty": [3, 1, 2, 5, 4],
    "price": [2.0, 2.5, 6.0, 5.5, 2.0],
})
groups = sales.groupby("shop")
for name, part in groups:
    print(name, "has", len(part), "rows")
print(groups["qty"].sum())
```

Output:
```text
a has 3 rows
b has 2 rows
shop
a    9
b    6
Name: qty, dtype: int64
```

`groupby` alone calculates nothing. It only notes which row belongs to which group. The work happens when you ask for `sum`, `mean` or another function. In the result, each group is one row, and the group names are the index, in sorted order.

### Several numbers at once

**Named aggregation** gives you control over the columns: `new_name=(column, function)`.

```python
import pandas as pd

sales = pd.DataFrame({
    "shop": ["a", "b", "a", "b", "a"],
    "item": ["tea", "tea", "ink", "ink", "tea"],
    "qty": [3, 1, 2, 5, 4],
})
report = sales.groupby("shop", as_index=False).agg(
    orders=("qty", "size"),
    pieces=("qty", "sum"),
    largest=("qty", "max"),
    items=("item", "nunique"),
    spread=("qty", lambda s: s.max() - s.min()),
)
print(report)
```

Output:
```text
  shop  orders  pieces  largest  items  spread
0    a       3       9        4      2       2
1    b       2       6        5      2       4
```

With `as_index=False` the group stays a normal column, which is handy for joins and exports. Names of functions such as `"sum"` run fast compiled code. A `lambda` is called once for each group in Python, so with a million groups it is slow. Here you could compute `max` and `min` by name and subtract afterwards.

| Function | Gives |
|---|---|
| `size` | rows, with gaps |
| `count` | values that are not missing |
| `sum`, `mean`, `median`, `std` | the usual numbers |
| `min`, `max`, `first`, `last` | single values |
| `nunique` | how many different values |
| `quantile(0.9)` | a percentile |

### More than one key

`groupby(["shop", "item"])` makes one group for each combination that occurs. The result has an index with two levels. `reset_index()` turns the levels into columns, and `unstack()` moves the last level into the columns, which makes a cross table.

### Three traps

**Rows with a missing key disappear.** The default is `dropna=True`. So the sum over all groups can be smaller than the sum of the column. Pass `dropna=False`, or check that the totals agree.

**Categories that do not occur.** With a `category` column as key, `observed=True`, the default since pandas 3, shows only groups that exist. With `observed=False` you also get the empty ones, which is useful for a report that must always list all sizes.

**A mean of means is not the mean.** If shop a has 1000 orders and shop b has 10, the average of the two shop averages gives both the same weight. Compute the total mean from sums and counts.

```python
import pandas as pd

data = pd.DataFrame({
    "shop": ["a", "a", "a", None, "b"], "sum": [10, 20, 30, 40, 100]
})
print("all rows:", data["sum"].sum())
print("groups:", data.groupby("shop")["sum"].sum().sum())
print("mean of means:", data.groupby("shop")["sum"].mean().mean())
known = data.dropna(subset=["shop"])
print("real mean:", known["sum"].mean())
print("with gap:", data.groupby("shop", dropna=False).size().tolist())
```

Output:
```text
all rows: 200
groups: 160
mean of means: 60.0
real mean: 40.0
with gap: [3, 1, 1]
```

### Weighted averages

The mean price per piece is not the mean of the price column. It is the revenue divided by the pieces. Compute the product as a column first, sum both, and divide. This is faster and clearer than a custom function for each group.

### Exercise

For the `sales` table of the first example, compute the revenue, the pieces and the average price per piece for each item, sorted by revenue from high to low.

### Solution

```python
import pandas as pd

sales = pd.DataFrame({
    "item": ["tea", "tea", "ink", "ink", "tea"],
    "qty": [3, 1, 2, 5, 4],
    "price": [2.0, 2.5, 6.0, 5.5, 2.0],
})
report = (
    sales.assign(revenue=sales["qty"] * sales["price"])
    .groupby("item")
    .agg(revenue=("revenue", "sum"), pieces=("qty", "sum"))
    .assign(per_piece=lambda d: (d["revenue"] / d["pieces"]).round(2))
    .sort_values("revenue", ascending=False)
)
print(report)
```

Output:
```text
      revenue  pieces  per_piece
item
ink      39.5       7       5.64
tea      16.5       8       2.06
```

The order matters: multiply per row, then sum, then divide the sums.

### Key points

- groupby splits rows by key, calculates per group and combines the results.
- Use named aggregation with function names as text, which is fast and gives clear columns.
- Rows with a missing key are dropped unless you pass `dropna=False`.
- `size` counts rows, `count` counts existing values.
- Compute averages from sums and counts, not from averages of groups.

### Questions

Question: The sum of a groupby result is smaller than the sum of the column. Why?
Answer: Rows whose group key is missing are dropped by default, so their values are not in any group. I pass `dropna=False` to see them as a group of their own and then find out why the key is missing.

Question: What is the difference between size and count in a groupby?
Answer: `size` gives the number of rows in each group. `count` gives the number of values that are not missing, for each column. They differ when a column has gaps.

Question: Why is a lambda in agg slow, and what do you do about it?
Answer: The lambda is called in Python once per group, while names such as "sum" run compiled code over all groups at once. I express the calculation with built-in aggregations on prepared columns and combine them afterwards.

Question: What does as_index=False do?
Answer: The group keys stay ordinary columns and the result gets a simple index from 0. That makes the next join or export easier. The alternative is `reset_index()` afterwards.

## Transform, filter and apply within groups
Sometimes you do not want one row for each group. You want to compare each row with its group: which share of the shop's sales is this order? Is this value far from the usual one for this machine? For this, the group result must come back to every row.

### transform keeps the rows

```python
import pandas as pd

sales = pd.DataFrame({
    "shop": ["a", "b", "a", "b", "a"],
    "amount": [30, 10, 50, 30, 20],
})
by_shop = sales.groupby("shop")["amount"]
sales["shop_total"] = by_shop.transform("sum")
sales["share"] = sales["amount"] / sales["shop_total"]
sales["above_mean"] = sales["amount"] > by_shop.transform("mean")
print(sales)
```

Output:
```text
  shop  amount  shop_total  share  above_mean
0    a      30         100   0.30       False
1    b      10          40   0.25       False
2    a      50         100   0.50        True
3    b      30          40   0.75        True
4    a      20         100   0.20       False
```

`agg` returned two rows, one for each shop. `transform` returns five values, one for each original row, in the original order. So you can assign it directly as a column. In SQL this is a window function: `SUM(amount) OVER (PARTITION BY shop)`.

### Ready functions that look at neighbors

Several group methods work like transform and keep all rows:

| Method | Gives |
|---|---|
| `cumsum()` | running total within the group |
| `cumcount()` | position within the group: 0, 1, 2 |
| `rank()` | place within the group |
| `shift(1)` | value of the row before in the same group |
| `diff()` | change from the row before |
| `ffill()` | last known value of the same group |
| `head(2)`, `nth(0)` | first rows of each group |

```python
import pandas as pd

logins = pd.DataFrame({
    "user": ["ana", "ben", "ana", "ana", "ben"],
    "day": pd.to_datetime(
        ["2026-03-01", "2026-03-01", "2026-03-02", "2026-03-09", "2026-03-04"]
    ),
}).sort_values(["user", "day"])
by_user = logins.groupby("user")
logins["visit"] = by_user.cumcount() + 1
logins["days_since"] = by_user["day"].diff().dt.days
logins["new_streak"] = logins["days_since"].isna() | (logins["days_since"] > 1)
logins["streak"] = logins.groupby("user")["new_streak"].cumsum()
print(logins.to_string(index=False))
```

Output:
```text
user        day  visit  days_since  new_streak  streak
 ana 2026-03-01      1         NaN        True       1
 ana 2026-03-02      2         1.0       False       1
 ana 2026-03-09      3         7.0        True       2
 ben 2026-03-01      1         NaN        True       1
 ben 2026-03-04      2         3.0        True       2
```

This little program contains a pattern that interviewers love, called **gaps and islands**. Mark each row that starts something new, and take the running sum of the marks. All rows of one streak then share a number, and you can group by it. Sort first: `diff`, `shift` and `cumsum` depend on the order of the rows.

### filter keeps or drops whole groups

`groupby(...).filter(f)` keeps all rows of the groups for which `f` returns True. It calls Python once per group. The version with transform is faster and does the same:

```python
import pandas as pd

sales = pd.DataFrame({"shop": list("aabcc"), "amount": [5, 9, 100, 7, 8]})
print(sales.groupby("shop").filter(lambda g: len(g) >= 2)["shop"].tolist())
size = sales.groupby("shop")["amount"].transform("size")
print(sales[size >= 2]["shop"].tolist())
```

Output:
```text
['a', 'a', 'c', 'c']
['a', 'a', 'c', 'c']
```

### apply for everything else

`groupby(...).apply(f)` gives your function the table of each group and collects whatever it returns: a number, a Series or a table. It is the most flexible tool and the slowest. Since pandas 3, the group columns are not part of the table that your function receives.

Use this order: a named aggregation first, then `transform` or a ready method, and `apply` only if nothing else fits.

```python
import pandas as pd

trips = pd.DataFrame({
    "driver": ["x", "x", "y", "y", "y"],
    "km": [10, 30, 5, 8, 20],
    "minutes": [20, 40, 15, 16, 30],
})


def summary(part):
    longest = part.loc[part["km"].idxmax()]
    return pd.Series({
        "speed": part["km"].sum() / part["minutes"].sum() * 60,
        "minutes_of_longest": longest["minutes"],
    })


print(trips.groupby("driver").apply(summary))
```

Output:
```text
            speed  minutes_of_longest
driver
x       40.000000                40.0
y       32.459016                30.0
```

### Which one do I need?

| Question | Tool | Rows in the result |
|---|---|---|
| One number per group | `agg` | one per group |
| A group value next to each row | `transform` | as before |
| Keep groups that satisfy a rule | `transform` and a mask | fewer |
| Something that needs several columns at once | prepared columns, else `apply` | depends |

### Exercise

For each machine, mark the values that are more than twice the median of the same machine: `machine` `[m1, m1, m1, m2, m2, m2]`, `value` `[10, 11, 40, 100, 90, 110]`.

### Solution

```python
import pandas as pd

data = pd.DataFrame({
    "machine": ["m1", "m1", "m1", "m2", "m2", "m2"],
    "value": [10, 11, 40, 100, 90, 110],
})
usual = data.groupby("machine")["value"].transform("median")
print(data[data["value"] > 2 * usual])
```

Output:
```text
  machine  value
2      m1     40
```

One limit for all machines would never work here, since normal values of m2 are far above the strange value of m1.

### Key points

- `agg` returns one row per group, `transform` one value per original row.
- `cumsum`, `shift`, `diff`, `rank` and `cumcount` work within groups and need sorted rows.
- Mark the starts and take the running sum to number streaks.
- `apply` is flexible and slow, so use it last.

### Questions

Question: When would you use transform and not agg?
Answer: When I need the group value next to every original row, such as each order's share of its shop's total or a comparison with the group mean. `agg` returns one row per group, so I would have to join it back.

Question: How do you number consecutive days of activity for each user?
Answer: I sort by user and day, compute the difference to the previous day within each user, and mark rows where it is missing or larger than one day. The cumulative sum of this mark within each user gives a number for each streak, and I group by it to count its length.

Question: How do you take the first two rows of each group?
Answer: I sort the table in the order that defines "first" and call `groupby("key").head(2)`. Another way is `cumcount()` within the group and a filter for values below 2.

Question: Why avoid groupby apply on large data?
Answer: It calls a Python function for each group and builds a small table each time. With many groups this is far slower than built-in aggregations. I first try to prepare columns and use `agg` or `transform`.

## Merge tables without surprises
Orders are in one table and customers in another. To see names next to orders, you join them on a common key. In pandas this is `merge`. The syntax is one line. The danger is in the keys: a wrong key multiplies or loses rows without any message.

### The kinds of join

```python
import pandas as pd

orders = pd.DataFrame({
    "order": [1, 2, 3], "customer": [10, 10, 30], "sum": [5, 7, 9]
})
customers = pd.DataFrame({"customer": [10, 20], "name": ["Ana", "Ben"]})

for how in ("inner", "left", "outer"):
    print(how)
    print(orders.merge(customers, on="customer", how=how))
```

Output:
```text
inner
   order  customer  sum name
0      1        10    5  Ana
1      2        10    7  Ana
left
   order  customer  sum name
0      1        10    5  Ana
1      2        10    7  Ana
2      3        30    9  NaN
outer
   order  customer  sum name
0    1.0        10  5.0  Ana
1    2.0        10  7.0  Ana
2    NaN        20  NaN  Ben
3    3.0        30  9.0  NaN
```

| `how` | Keeps |
|---|---|
| `inner` (default) | only rows with a match on both sides |
| `left` | all rows of the left table, gaps where nothing matches |
| `right` | all rows of the right table |
| `outer` | everything |
| `left_anti`, `right_anti` | only rows **without** a match (since pandas 3) |
| `cross` | every row with every row |

Think about which rows you may lose. If you join orders with customers and use `inner`, orders of unknown customers vanish, and the revenue shrinks. So `left` from the main table is the usual choice. Note that `sum` and `order` became numbers with a fraction in the outer join, because gaps appeared.

### When keys have other names

Use `left_on="customer_id", right_on="id"`. Both columns stay in the result, so drop one. If both tables have other columns with the same name, pandas adds `_x` and `_y`. Choose better endings with `suffixes=("_order", "_customer")`.

### Rows that multiply

If a key occurs twice in the right table, each matching left row is copied. With 2 on the left and 3 on the right, you get 6.

```python
import pandas as pd

orders = pd.DataFrame({"order": [1, 2], "customer": [10, 10], "sum": [5, 7]})
phones = pd.DataFrame({"customer": [10, 10], "phone": ["111", "222"]})

both = orders.merge(phones, on="customer")
print("rows", len(both), "revenue", both["sum"].sum(), "real", orders["sum"].sum())
try:
    orders.merge(phones, on="customer", validate="many_to_one")
except pd.errors.MergeError as error:
    print("stopped:", str(error)[:55])
```

Output:
```text
rows 4 revenue 24 real 12
stopped: Merge keys are not unique in right dataset; not a many-
```

The revenue doubled. This is the most common error in reports. `validate="many_to_one"` says: many orders may share a customer, but each customer occurs once on the right. If that is not true, pandas raises an error. The other values are `one_to_one`, `one_to_many` and `many_to_many`. Write `validate` in every merge that matters.

The repair depends on the question. Do you need one phone per customer? Then reduce the right table first, for example to the newest number. Do you need all? Then never sum an amount after this join.

### Rows without a partner

```python
import pandas as pd

orders = pd.DataFrame({"order": [1, 2, 3], "customer": ["A1", "a1 ", "C3"]})
customers = pd.DataFrame({"customer": ["A1", "C3"], "name": ["Ana", "Cyd"]})
check = orders.merge(customers, on="customer", how="left", indicator=True)
print(check["_merge"].value_counts().to_dict())
print(check.loc[check["_merge"] == "left_only", "customer"].tolist())

orders["customer"] = orders["customer"].str.strip().str.upper()
print(orders.merge(customers, on="customer")["name"].tolist())
```

Output:
```text
{'both': 2, 'left_only': 1, 'right_only': 0}
['a1 ']
['Ana', 'Ana', 'Cyd']
```

`indicator=True` adds a column that says where each row was found. Look at the rows without a match before you accept them. The usual causes are spaces, upper and lower case, and different types. If one key is `int64` and the other is text, pandas raises a `ValueError`. That is lucky, because there is an error that you can see.

Missing keys match each other in pandas: a gap on the left joins with a gap on the right. SQL does not do this. Drop rows with missing keys before the join if they mean "unknown".

### Before and after

1. Same type and same spelling of the key on both sides?
2. Is the key unique on the side where it should be? State it with `validate`.
3. After the join: is the number of rows what you expected? For a left join on a unique key it is exactly the number of rows on the left.
4. How many rows found no partner?

### Exercise

Find all products that were never sold: `products` has `sku` `[a, b, c]`, and `sales` has `sku` `[a, a, c]`. Do it in one way with `merge` and in one way with `isin`.

### Solution

```python
import pandas as pd

products = pd.DataFrame({"sku": ["a", "b", "c"], "name": ["tea", "ink", "pad"]})
sales = pd.DataFrame({"sku": ["a", "a", "c"], "qty": [1, 2, 3]})
found = products.merge(sales[["sku"]].drop_duplicates(), how="left", indicator=True)
print(found.loc[found["_merge"] == "left_only", "name"].tolist())
print(products.loc[~products["sku"].isin(sales["sku"]), "name"].tolist())
```

Output:
```text
['ink']
['ink']
```

This is an **anti join**. For a single key, `isin` is the shortest way. For several key columns, use the merge.

### Key points

- `left` from the main table is the safe default. `inner` can drop rows silently.
- A repeated key on both sides multiplies rows and inflates sums.
- State your expectation with `validate`, and look at unmatched rows with `indicator=True`.
- Keys must have the same type and the same spelling.
- Compare the number of rows before and after.

### Questions

Question: After a left merge, your table has more rows than before. Why?
Answer: The key is not unique in the right table, so each left row was repeated for every match. I remove the duplicates on the right or choose the full key, and add `validate="many_to_one"` so that it fails loudly next time.

Question: How do you find rows of one table that have no match in another?
Answer: With `isin` and a negated mask for a single key, or with a left merge and `indicator=True`, keeping rows marked `left_only`. In pandas 3 there is also `how="left_anti"`.

Question: Two tables should match, but the merge returns almost nothing. What do you check?
Answer: The types of the keys, then the spelling: spaces, case, leading zeros. I print a few keys from both sides with `repr` and count matches with `indicator=True`. I also check that I join on the right columns.

Question: How do missing values in the key behave in a merge?
Answer: pandas matches a gap with a gap, unlike SQL, where NULL never equals NULL. So several rows with a missing key on both sides are combined with each other. I remove or treat such rows before the join.

## Concat, joins on the index and nearest matches
`merge` puts columns side by side by key. Sometimes you need something else: twelve monthly files under each other, two tables with the same index, or the last known price before each sale. These are the other ways to combine tables.

### concat puts tables under each other

```python
import pandas as pd

jan = pd.DataFrame({"shop": ["a", "b"], "sum": [5, 7]})
feb = pd.DataFrame({"shop": ["a"], "sum": [6], "note": ["new"]})
year = pd.concat({"jan": jan, "feb": feb}, names=["month", None])
print(year)
print(year.reset_index(level="month").reset_index(drop=True))
```

Output:
```text
        shop  sum note
month
jan   0    a    5  NaN
      1    b    7  NaN
feb   0    a    6  new
  month shop  sum note
0   jan    a    5  NaN
1   jan    b    7  NaN
2   feb    a    6  new
```

- Columns are matched by **name**, not by position. A column that is missing in one table gets gaps there. So a typing error in one file, such as `Sum`, gives two half-empty columns. Compare the columns of the files first.
- The old labels stay, so they repeat. `ignore_index=True` gives new ones.
- With a dictionary, the keys become an extra level of the index and tell you where each row came from.

### Collect in a list, join once

```python
import pandas as pd

parts = []
for month in range(1, 4):
    part = pd.DataFrame({"month": [month] * 2, "sum": [month * 10, month * 20]})
    parts.append(part)
all_months = pd.concat(parts, ignore_index=True)
print(len(all_months), all_months["sum"].sum())
```

Output:
```text
6 180
```

Do not call `concat` inside the loop with the growing table. Each call copies everything so far, so the time grows with the square of the number of files. Collect the parts in a list, and join once at the end. For files, the list is `[pd.read_csv(p) for p in sorted(folder.glob("*.csv"))]`.

### Side by side, by index

`pd.concat([a, b], axis=1)` and `a.join(b)` put tables next to each other and match by **index**. `join` keeps all rows of `a` by default. They are handy after several groupby results, which all have the key as index.

> `concat` with `axis=1` also matches by label. If you filtered one table and not the other, rows can be shifted or filled with gaps. If the index means nothing, reset it in both tables first.

### The nearest earlier row: merge_asof

A price is valid until the next change. For each sale you need the last price **before** it. The times never match exactly, so an ordinary merge finds nothing.

```python
import pandas as pd

prices = pd.DataFrame({
    "time": pd.to_datetime(["2026-05-01 09:00", "2026-05-01 12:00"]),
    "price": [10, 12],
})
sales = pd.DataFrame({
    "time": pd.to_datetime(
        ["2026-05-01 08:00", "2026-05-01 11:59", "2026-05-01 12:00"]
    ),
    "qty": [1, 2, 3],
})
print(pd.merge_asof(sales, prices, on="time"))
```

Output:
```text
                 time  qty  price
0 2026-05-01 08:00:00    1    NaN
1 2026-05-01 11:59:00    2   10.0
2 2026-05-01 12:00:00    3   12.0
```

Both tables must be sorted by the key. By default it looks backward, and the exact time counts as a match. `direction="forward"` or `"nearest"` changes that. `by="product"` matches within each product, and `tolerance=pd.Timedelta("2h")` refuses matches that are too old. Nothing in standard `merge` can do this without huge intermediate tables.

### Join on a range

"Which campaign was active on the day of the order?" The condition is `start <= day <= end`. pandas has no direct join for this. For small tables, use `merge(how="cross")` and filter. For campaigns that do not overlap, use `merge_asof` on the start and then set matches to a gap where `day > end`. For large tables, let a database do it.

### Which tool?

| Task | Tool |
|---|---|
| Same columns, more rows | `pd.concat([...], ignore_index=True)` |
| More columns by a key | `merge` |
| More columns by the index | `join` or `concat(axis=1)` |
| Last known value before a time | `merge_asof` |
| Fill gaps from a second table | `combine_first` |
| Look up one column by key | `df["id"].map(series)` |

The last one is the light version of a left join. If `names` is a Series with the customer number as index, then `orders["customer"].map(names)` adds the name without any risk of more rows, because `map` raises an error if the index of `names` has duplicates.

### Exercise

You have temperatures at 10:00 and 11:00 (20 and 26) and events at 10:20 and 13:00. Give each event the latest temperature that is not older than one hour.

### Solution

```python
import pandas as pd

temps = pd.DataFrame({
    "time": pd.to_datetime(["2026-07-01 10:00", "2026-07-01 11:00"]),
    "temp": [20, 26],
})
events = pd.DataFrame({
    "time": pd.to_datetime(["2026-07-01 10:20", "2026-07-01 13:00"])
})
print(pd.merge_asof(events, temps, on="time", tolerance=pd.Timedelta("1h")))
```

Output:
```text
                 time  temp
0 2026-07-01 10:20:00  20.0
1 2026-07-01 13:00:00   NaN
```

The second event gets a gap, because the last measurement is two hours old. An honest gap is better than an old value that looks new.

### Key points

- `concat` stacks tables and matches columns by name. Use `ignore_index=True` when labels mean nothing.
- Collect parts in a list and concatenate once.
- `join` and `concat(axis=1)` match by index, not by position.
- `merge_asof` finds the last earlier row, needs sorted keys and can limit the age.
- `map` with a Series is a safe lookup for one column.

### Questions

Question: What is the difference between merge, join and concat?
Answer: `merge` combines columns by key values. `join` does the same with the index as key by default. `concat` stacks tables under each other, or side by side by index with `axis=1`.

Question: Why is calling concat in a loop slow?
Answer: Each call builds a new table and copies all earlier rows, so the total work grows with the square of the number of parts. I append the parts to a list and call `concat` once.

Question: How do you attach to each trade the last quote before it?
Answer: I sort both tables by time and use `pd.merge_asof(trades, quotes, on="time", by="symbol")`. It takes the latest quote at or before the trade. With `tolerance` I refuse quotes that are too old.

Question: You concatenate two tables with axis=1 and get many gaps. Why?
Answer: `concat` lines rows up by index label. The two tables have different labels, for example after filtering or sorting. I reset the index of both if position is what counts, or I merge on a real key.

## Reshape with pivot, melt and crosstab
The same facts can be stored in two shapes. A **long** table has one row for each fact: city, month, temperature. A **wide** table has one row for each city and one column for each month. People like to read wide tables. Programs work better with long ones. You will change between them often.

### Long to wide and back

```python
import pandas as pd

wide = pd.DataFrame({"city": ["Pune", "Oslo"], "jan": [21, -4], "feb": [23, -3]})
long = wide.melt(id_vars="city", var_name="month", value_name="temp")
print(long)
back = long.pivot(index="city", columns="month", values="temp")
print(back)
```

Output:
```text
   city month  temp
0  Pune   jan    21
1  Oslo   jan    -4
2  Pune   feb    23
3  Oslo   feb    -3
month  feb  jan
city
Oslo    -3   -4
Pune    23   21
```

`melt` keeps the columns in `id_vars` and turns all others into two columns: one with the old column name and one with the value. `pivot` does the opposite. The months come out in alphabetical order, because the text knows nothing about calendars. Real dates or an ordered category give the right order. The word `month` above the columns is the name of the column index. Remove it with `back.columns.name = None`.

### Why long is better for work

With a long table, a new month is just more rows. Filtering, grouping and plotting use the same code for one month or fifty. In the wide table, "the mean over all months" and "the mean over all cities" are two different operations. So clean and calculate in long form, and make it wide at the end for the reader.

### pivot_table when cells repeat

`pivot` needs exactly one value for each cell. If two rows want the same cell, it raises an error. `pivot_table` combines them with a function.

```python
import pandas as pd

sales = pd.DataFrame({
    "shop": ["a", "a", "b", "a"],
    "day": ["mon", "mon", "mon", "tue"],
    "sum": [10, 30, 5, 7],
})
try:
    sales.pivot(index="shop", columns="day", values="sum")
except ValueError as error:
    print(error)
print(sales.pivot_table(
    index="shop", columns="day", values="sum",
    aggfunc="sum", fill_value=0, margins=True,
))
```

Output:
```text
Index contains duplicate entries, cannot reshape
day   mon  tue  All
shop
a      40    7   47
b       5    0    5
All    45    7   52
```

The default function is the **mean**, not the sum. Always write `aggfunc`, or a report of sales shows averages. `margins=True` adds the totals. If `pivot` complains, look at the duplicates first. `pivot_table` hides them, and they may be an error in the data.

### crosstab for counting pairs

```python
import pandas as pd

people = pd.DataFrame({
    "plan": ["free", "free", "pro", "free", "pro"],
    "left": ["yes", "no", "no", "yes", "no"],
})
print(pd.crosstab(people["plan"], people["left"]))
print(pd.crosstab(people["plan"], people["left"], normalize="index").round(2))
```

Output:
```text
left  no  yes
plan
free   1    2
pro    2    0
left    no   yes
plan
free  0.33  0.67
pro   1.00  0.00
```

`normalize="index"` gives shares for each row, `"columns"` for each column and `"all"` for the whole table. Read the question carefully: "how many of the free users left" needs the rows.

### stack and unstack

After a groupby with two keys, the result has two index levels. `unstack()` moves the inner level into the columns. `stack()` moves the columns back into the index. So `df.groupby(["shop", "day"])["sum"].sum().unstack(fill_value=0)` is the same table as the pivot above, without the totals.

### Several kinds of values in the column names

Files from spreadsheets often have columns such as `sales_2025`, `sales_2026`, `cost_2025`, `cost_2026`. `pd.wide_to_long` splits such names. Or melt first, split the name with `str.split("_", expand=True)`, and pivot the first part back. The goal is the same: one row for each shop and year, with the columns `sales` and `cost`.

### Exercise

Turn this wide table into one row for each shop and year with the columns `sales` and `cost`: `{"shop": ["a"], "sales_2025": [10], "sales_2026": [12], "cost_2025": [4], "cost_2026": [5]}`.

### Solution

```python
import pandas as pd

wide = pd.DataFrame({
    "shop": ["a"], "sales_2025": [10], "sales_2026": [12],
    "cost_2025": [4], "cost_2026": [5],
})
long = pd.wide_to_long(
    wide, stubnames=["sales", "cost"], i="shop", j="year", sep="_"
).reset_index()
print(long)
```

Output:
```text
  shop  year  sales  cost
0    a  2025     10     4
1    a  2026     12     5
```

`stubnames` are the starts of the column names, `i` is the key of a row, and `j` names the new column for the ending.

### Key points

- Long tables have one row per fact and are best for calculation. Wide tables are for reading.
- `melt` goes from wide to long, `pivot` from long to wide.
- `pivot` fails when a cell has two values, and `pivot_table` combines them, by the mean unless you say otherwise.
- `crosstab` counts pairs of categories and can show shares by row or column.

### Questions

Question: What is the difference between pivot and pivot_table?
Answer: `pivot` only rearranges and raises an error if two rows belong to the same cell. `pivot_table` aggregates such rows, by default with the mean. I use `pivot` when I expect unique cells, because the error tells me about duplicates.

Question: What does tidy or long data mean, and why prefer it?
Answer: Each row is one observation and each column one variable, for example city, month, temperature. New months become new rows, so the same code for filtering, grouping and plotting keeps working.

Question: A pivot table of sales shows 20 where you expected 40. What do you suspect?
Answer: The default aggregation is the mean. Two orders of 10 and 30 give 20. I set `aggfunc="sum"` explicitly.

Question: How do you compute the share of each answer within each group of users?
Answer: With `pd.crosstab(df["group"], df["answer"], normalize="index")`, which divides each row by its total. The same works with `groupby("group")["answer"].value_counts(normalize=True)`.
