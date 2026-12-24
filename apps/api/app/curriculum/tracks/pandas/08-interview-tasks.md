---
title: Interview preparation
level: advanced
---

## How pandas is asked in interviews
A pandas interview is usually practical. You get a table and a question, and you write code while somebody watches. They look at correct results, at the traps that you notice, and at how you talk about your steps. This lesson shows the usual forms and the questions behind them.

### The forms

| Form | What they look for |
|---|---|
| Live task on a small table | groupby, merge, window logic, gaps |
| Take-home analysis | checks, clear structure, a conclusion |
| "What does this print?" | alignment, copies, types |
| Review of slow code | vectorized thinking, memory |
| Discussion | when to use SQL, pandas or something else |

### A method for live tasks

1. **Repeat the question** in your own words and give an example result.
2. **Ask about the data**: what is one row, can keys repeat, can values be missing, how are ties treated, how large is it?
3. **Say the plan** before you type: "I sort, take the difference per user, mark new sessions, and count."
4. **Build step by step**, and look at the result after each step.
5. **Test an edge**: a user with one row, an empty group, a tie.
6. **Say the limits**: "For a hundred million rows I would do this in the database."

### pandas and SQL side by side

Many interviewers think in SQL. This table helps you to translate.

| SQL | pandas |
|---|---|
| `SELECT a, b` | `df[["a", "b"]]` |
| `WHERE x > 1 AND y = 'k'` | `df[(df["x"] > 1) & (df["y"] == "k")]` |
| `GROUP BY` with `SUM` | `groupby(...).agg(total=("x", "sum"))` |
| `HAVING` | a mask after the aggregation |
| `COUNT(*)`, `COUNT(x)` | `size`, `count` |
| `COUNT(DISTINCT x)` | `nunique` |
| `LEFT JOIN` | `merge(how="left")` |
| `UNION ALL` | `pd.concat` |
| `ROW_NUMBER() OVER (...)` | sort, then `groupby(...).cumcount() + 1` |
| `LAG(x)` | `groupby(...)["x"].shift(1)` |
| `SUM(x) OVER (PARTITION BY k)` | `groupby("k")["x"].transform("sum")` |
| `CASE WHEN` | `np.select` |

Two differences are asked often. In SQL, `NULL` never joins with `NULL`, but pandas joins gaps with gaps. And a SQL table has no order, while a DataFrame has one, together with labels.

### What does it print?

```python
import pandas as pd

s = pd.Series([1, 2, 3], index=[2, 0, 1])
print(s[0], s.iloc[0])

a = pd.Series([1, 2], index=["x", "y"])
b = pd.Series([10, 20], index=["y", "x"])
print((a + b).to_dict())

t = pd.DataFrame({"g": ["p", None, "p"], "v": [1, 2, 3]})
print(t.groupby("g")["v"].sum().to_dict(), t["v"].sum())

print(pd.Series([None, None], dtype="float64").sum(), pd.Series([True, True]).sum())
print(pd.Series([3, 1, 2]).sort_values().index.tolist())
```

Output:
```text
2 1
{'x': 21, 'y': 12}
{'p': 4} 6
0.0 2
[1, 2, 0]
```

Go through them slowly. `s[0]` looks for the **label** 0, which is the second value, and `iloc[0]` takes the first position. The addition matches labels. The group without a key is dropped, so the parts do not add up to the total. The sum of only gaps is 0. And after sorting, the index shows where the values came from.

### Traps to name on your own

Naming a risk before the interviewer does is the strongest sign of experience:

- "This merge multiplies rows if the key repeats, so I add `validate`."
- "groupby drops missing keys, so I check the total."
- "The mean per day needs the days without sales."
- "I sort first, because `shift` depends on the order."
- "Two rows can tie for first place. Do you want both?"

### Exercise

Translate into pandas: `SELECT city, COUNT(*) AS n, AVG(age) AS age FROM people WHERE age >= 18 GROUP BY city HAVING COUNT(*) > 1 ORDER BY n DESC`. Test it with cities `[a, a, b, a, b, c]` and ages `[20, 30, 40, 10, 50, 60]`.

### Solution

```python
import pandas as pd

people = pd.DataFrame({
    "city": ["a", "a", "b", "a", "b", "c"], "age": [20, 30, 40, 10, 50, 60]
})
result = (
    people[people["age"] >= 18]
    .groupby("city", as_index=False)
    .agg(n=("age", "size"), age=("age", "mean"))
    .query("n > 1")
    .sort_values("n", ascending=False, kind="stable")
)
print(result)
```

Output:
```text
  city  n   age
0    a  2  25.0
1    b  2  45.0
```

`WHERE` comes before the groupby and `HAVING` after it. Both cities have two rows, so the order between them is a tie. `kind="stable"` keeps them in the order of the names.

### Key points

- Repeat the task, ask about keys, gaps and ties, say the plan, then type.
- Know the pandas form for each SQL clause, above all the window functions.
- Labels, dropped keys, skipped gaps and row order explain most surprising results.
- Name the risks of your own code aloud.

### Questions

Question: How do you write SQL's ROW_NUMBER in pandas?
Answer: I sort the table by the order columns and use `groupby("key").cumcount() + 1`. A filter for the value 1 then gives the first row per key. For ranks with ties I use `rank` with the methods min or dense.

Question: What is the pandas version of HAVING?
Answer: A filter after the aggregation. I compute the aggregates with `agg` and then apply a mask or `query` to the result. The equivalent of WHERE is a filter before the groupby.

Question: When would you do the work in SQL and not in pandas?
Answer: When the data is in a database and the result is much smaller than the input, since filtering and grouping there avoids moving the data. I use pandas for steps that are awkward in SQL, for charts, for models and for quick exploration.

Question: s[0] and s.iloc[0] return different values. Why?
Answer: For an index of whole numbers, `s[0]` looks up the label 0, while `iloc[0]` takes the first position. After sorting or filtering the two differ. I always write `loc` or `iloc` to be clear.

## Tasks with full solutions
These are the tasks that come up again and again, in different clothes. Try each one before you read the solution. Say aloud what you do, and think about gaps, ties and users with a single row.

### Task 1: second highest per group

"Find the second highest salary in each team. Teams with only one distinct salary do not appear."

```python
import pandas as pd

staff = pd.DataFrame({
    "team": ["a", "a", "a", "b", "b", "c"],
    "name": ["p", "q", "r", "s", "t", "u"],
    "pay": [90, 90, 70, 50, 60, 80],
})
staff["place"] = staff.groupby("team")["pay"].rank(ascending=False, method="dense")
print(staff[staff["place"] == 2])
```

Output:
```text
  team name  pay  place
2    a    r   70    2.0
3    b    s   50    2.0
```

`dense` is the key: in team a, two people share the top, and 70 is the second **distinct** value. With `min` it would be third place, and team a would be missing. Ask which one is meant.

### Task 2: sessions

"A new session starts after 30 minutes without a click. Give the number of sessions and the length of the longest session for each user."

```python
import pandas as pd

clicks = pd.DataFrame({
    "user": ["x"] * 4 + ["y"],
    "at": pd.to_datetime([
        "2026-05-01 10:00", "2026-05-01 10:20", "2026-05-01 12:00",
        "2026-05-01 12:05", "2026-05-01 09:00",
    ]),
}).sort_values(["user", "at"])
gap = clicks.groupby("user")["at"].diff()
clicks["session"] = (gap > pd.Timedelta("30min")).groupby(clicks["user"]).cumsum()
spans = clicks.groupby(["user", "session"])["at"].agg(["min", "max"])
spans["minutes"] = (spans["max"] - spans["min"]).dt.total_seconds() / 60
print(spans.groupby("user")["minutes"].agg(sessions="size", longest="max"))
```

Output:
```text
      sessions  longest
user
x            2     20.0
y            1      0.0
```

The first click of each user has no gap before it. The comparison with a missing value is False, so the numbering starts at 0. This is the pattern of marks and running sums again. User y has one click and so one session of length 0. Say that you noticed.

### Task 3: retention by cohort

"Group users by the month of their first order. Which share of each group ordered again in the following months?"

```python
import pandas as pd

orders = pd.DataFrame({
    "user": [1, 2, 3, 1, 2, 1, 4],
    "month": pd.PeriodIndex([
        "2026-01", "2026-01", "2026-02", "2026-02", "2026-03", "2026-03", "2026-02",
    ], freq="M"),
})
orders["start"] = orders.groupby("user")["month"].transform("min")
orders["age"] = (
    orders["month"].dt.year * 12 + orders["month"].dt.month
    - orders["start"].dt.year * 12 - orders["start"].dt.month
)
users = orders.pivot_table(
    index="start", columns="age", values="user", aggfunc="nunique", fill_value=0
)
print(users.div(users[0], axis=0).round(2))
```

Output:
```text
age        0    1    2
start
2026-01  1.0  0.5  1.0
2026-02  1.0  0.0  0.0
```

`transform("min")` writes the first month next to each order. `age` counts the months since then. `nunique` counts a user once, even with several orders in a month. Column 0 is always 1. A zero for the group of February in month 2 does not mean that nobody came back: that month lies in the future. Mark such cells as unknown in a real report.

### Task 4: running total with a limit

"On which day does each shop reach 100 in sales?"

```python
import pandas as pd

sales = pd.DataFrame({
    "shop": ["a", "a", "a", "b", "b"],
    "day": [1, 2, 3, 1, 2],
    "sum": [40, 70, 10, 30, 20],
}).sort_values(["shop", "day"])
sales["so_far"] = sales.groupby("shop")["sum"].cumsum()
reached = sales[sales["so_far"] >= 100].drop_duplicates("shop")[["shop", "day"]]
print(sales[["shop"]].drop_duplicates().merge(reached, how="left"))
```

Output:
```text
  shop  day
0    a  2.0
1    b  NaN
```

The last line brings back the shops that never reach the goal. Without it, shop b would silently be missing.

### Task 5: overlapping bookings

"Find bookings of a room that overlap with an earlier one."

```python
import pandas as pd

book = pd.DataFrame({
    "room": ["r1", "r1", "r1", "r2"],
    "start": [9, 10, 13, 9],
    "end": [12, 11, 14, 10],
}).sort_values(["room", "start"])
latest = book.groupby("room")["end"].transform(lambda s: s.cummax().shift())
print(book[book["start"] < latest])
```

Output:
```text
  room  start  end
1   r1     10   11
```

Comparing only with the row before is a common mistake: a long booking can overlap with several later ones. `cummax` keeps the latest end so far. The sign `<` means that a booking may start exactly when another ends. Ask if that is allowed.

### Exercise

"For each user, find the longest run of consecutive days with activity." Use user `u` with the days 1, 2, 3, 7, 8 and user `v` with day 5. A day can occur twice.

### Solution

```python
import pandas as pd

log = pd.DataFrame({"user": list("uuuuuuv"), "day": [1, 2, 2, 3, 7, 8, 5]})
log = log.drop_duplicates().sort_values(["user", "day"])
log["run"] = log["day"] - log.groupby("user").cumcount()
print(log.groupby(["user", "run"]).size().groupby("user").max())
```

Output:
```text
user
u    3
v    1
dtype: int64
```

This is a second trick for runs: within consecutive days, the day minus the position is constant. For real dates, subtract `pd.to_timedelta(position, unit="D")`. Dropping duplicates first is essential, or the repeated day 2 breaks the run.

### Key points

- `rank` with `dense` answers "second highest distinct value".
- Marks plus a running sum number sessions and streaks.
- Cohorts need the first month per user by `transform("min")` and the difference in months.
- Bring back groups that a filter removed, and say what an empty result means.
- For overlaps, compare with the largest end so far.

### Questions

Question: How do you find the second highest value per group?
Answer: I rank within the group in descending order with the method dense and keep place 2. Dense counts distinct values, so ties at the top do not hide the second value. If rows count and not values, I sort and use `cumcount`.

Question: How do you split click events into sessions?
Answer: I sort by user and time, take the time difference within each user and mark rows where it is larger than the limit. The cumulative sum of the marks per user numbers the sessions, and I group by user and session for the statistics.

Question: How do you build a retention table?
Answer: I find the first month of each user with `transform("min")`, compute the number of months since then for each order, and pivot the count of distinct users by start month and age. Dividing by the first column gives shares. Months that have not happened yet are marked as unknown.

## Scenario questions about real data work
Later in the interview the questions become longer and have no single right answer. They describe a situation from work and ask what you would do. Here are typical ones with answers that you can adapt. Notice the order: first find out, then act, then prevent.

### "The revenue in your report is 8 percent higher than in the accounting system."

First I compare on a small scale: one day, one shop, then single orders, until I find an order that differs. Typical causes, in the order in which I check them:

1. A join that multiplied rows. I compare the number of rows and the sum before and after each merge.
2. Different definitions: with or without tax, returns, canceled orders, shipping.
3. Different day limits: UTC in one system, local time in the other.
4. Duplicate loads of the same file.

I write down the cause, repair it, and add a check that compares the total with a second source each month.

### "This job takes three hours. Make it faster."

I measure each step. Say that 90 percent is `df.apply(price_rule, axis=1)` over 20 million rows. I rewrite the rule with `np.select` and `map`, and test on a sample that both versions agree. If reading takes long, I convert the CSV once to Parquet and load only the needed columns. If it is a merge, I check for repeated keys and select columns first. Then I ask whether the whole history must be computed each night, or only the last day.

```python
import numpy as np
import pandas as pd

rng = np.random.default_rng(1)
data = pd.DataFrame({"kind": rng.choice(list("abc"), 5000), "x": rng.random(5000)})


def rule(row):
    if row["kind"] == "a":
        return row["x"] * 2
    return row["x"] + 1 if row["x"] > 0.5 else 0.0


old = data.sample(500, random_state=0).apply(rule, axis=1)
cases = [data["kind"] == "a", data["x"] > 0.5]
values = [data["x"] * 2, data["x"] + 1]
new = pd.Series(np.select(cases, values), index=data.index)
print("largest difference:", float((old - new.loc[old.index]).abs().max()))
```

Output:
```text
largest difference: 0.0
```

The comparison on a sample is what makes such a change safe. Without it, a faster job may be a wrong one.

### "A column was a number last month and is text now. What happened, and what do you do?"

Somebody typed "n/a" or a number with a comma, and one such value is enough to turn the whole column into text. I find the values that cannot be converted with `to_numeric(errors="coerce")` and look at them. Then I agree with the source on a rule. For the future, I state the types when reading, so the job stops with a clear message on the first bad value and does not go on with text.

### "How would you find out whether two versions of a table differ?"

I check shape, columns and types first. Then I merge both on the key with `how="outer"` and `indicator=True` to see rows that exist on one side only. For the common rows I compare column by column.

```python
import pandas as pd

old = pd.DataFrame({"id": [1, 2, 3], "city": ["Pune", "Oslo", "Lima"],
                    "n": [5, 6, 7]})
new = pd.DataFrame({"id": [2, 3, 4], "city": ["Oslo", "Lima", "Goa"],
                    "n": [6, 9, 1]})
both = old.merge(new, on="id", how="outer", indicator=True)
print("only old:", both.loc[both["_merge"] == "left_only", "id"].tolist())
print("only new:", both.loc[both["_merge"] == "right_only", "id"].tolist())
left, right = old.set_index("id"), new.set_index("id")
common = left.index.intersection(right.index)
print(left.loc[common].compare(right.loc[common]))
```

Output:
```text
only old: [1]
only new: [4]
      n
   self other
id
3   7.0   9.0
```

`compare` shows only cells that differ. For large tables I first compare the count and the sum for each month, and look closer only where they differ.

### "Which table do you want: 100 million rows in CSV files or a database?"

I ask what is needed. For a daily report by shop, I let the database group and take a few thousand rows. For an exploration, I take a random sample by user id, so that the history of each user is complete. For a repeated heavy job on files, I convert to Parquet, split by month, and use an engine such as DuckDB or Polars. I would not load 100 million rows of raw text into pandas.

### "Review this code."

```python
import pandas as pd


def report(files):
    df = pd.DataFrame()
    for f in files:
        df = pd.concat([df, pd.read_csv(f)])
    df = df.dropna()
    df = df.merge(pd.read_csv("shops.csv"), on="shop")
    df[df["sum"] < 0]["sum"] = 0
    return df.groupby("shop")["sum"].mean()
```

In order of damage: `dropna()` removes every row with any gap, perhaps most of them, without a word. The merge is an inner join, so sales of unknown shops vanish, and it has no `validate`. The assignment is chained and does nothing. Setting negative sums to zero is questionable anyway, because they are probably returns. `concat` in the loop is slow, and the labels repeat. The path of the shops file is fixed in the code. And nobody can see how many rows were lost.

### Exercise

Rewrite the function above. Take tables and not files as arguments, keep all rows, make the merge safe, and return the sum, the number of orders and the number of rows with an unknown shop.

### Solution

```python
import pandas as pd


def report(parts, shops):
    sales = pd.concat(parts, ignore_index=True)
    full = sales.merge(
        shops, on="shop", how="left", validate="many_to_one", indicator=True
    )
    unknown = int((full["_merge"] == "left_only").sum())
    full["region"] = full["region"].fillna("unknown")
    table = full.groupby("region").agg(total=("sum", "sum"), orders=("sum", "size"))
    return table, unknown


may = pd.DataFrame({"shop": ["a", "b"], "sum": [10, -2]})
june = pd.DataFrame({"shop": ["a", "z"], "sum": [5, 7]})
shops = pd.DataFrame({"shop": ["a", "b"], "region": ["north", "south"]})
table, unknown = report([may, june], shops)
print(table)
print("rows with unknown shop:", unknown)
```

Output:
```text
         total  orders
region
north       15       2
south       -2       1
unknown      7       1
rows with unknown shop: 1
```

The unknown shop is visible in the result, and returns lower the total as they should.

### Key points

- For wrong numbers, narrow down to one record that differs, then find the cause.
- Prove that a faster version gives the same result on a sample.
- In a review, name silent loss of rows first, style last.
- Compare tables by key with `indicator=True` and `compare`.
- End each answer with how you prevent the problem next time.

### Questions

Question: Your numbers do not match those of another team. How do you proceed?
Answer: I narrow the difference down by day and group until I have a single record that differs. Then I check joins for multiplied rows, compare definitions such as tax and returns, and check time zones. At the end we write down one definition and add an automatic comparison.

Question: How do you prove that your optimized version is correct?
Answer: I run the old and the new version on the same sample, including edge cases, and compare the results with a tolerance. I also compare totals on the full data once. Only then do I replace the old version.

Question: What is the first thing you look for when reviewing pandas code?
Answer: Places where rows vanish or multiply without notice: a bare `dropna`, inner joins, merges without `validate`, groupby with missing keys. These make results wrong. After that I look at chained assignment, row-wise loops and structure.

Question: Somebody asks for a sample of a huge user log. How do you take it?
Answer: I sample users, not rows, for example all users whose hashed id ends in a certain digit. Then each user has a complete history, which matters for sessions and retention. Taking the first rows would give only the oldest period.
