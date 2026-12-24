---
title: Dates and time series
level: intermediate
---

## Dates, durations and the dt accessor
Dates cause more trouble than any other type. They come as text in ten formats, `05/03` means two things, months have different lengths, and clocks change twice a year. pandas has strong tools for them, once the column has the right type.

### From text to dates

```python
import pandas as pd

text = pd.Series(["05/03/2026", "17/03/2026", "31/02/2026", ""])
days = pd.to_datetime(text, format="%d/%m/%Y", errors="coerce")
print(days.dtype)
print(days.tolist())
print("could not read:", text[days.isna()].tolist())
```

Output:
```text
datetime64[us]
[Timestamp('2026-03-05 00:00:00'), Timestamp('2026-03-17 00:00:00'), NaT, NaT]
could not read: ['31/02/2026', '']
```

Always give the `format` if you know it. It is faster, and it prevents a silent swap of day and month. `%d` is the day, `%m` the month as a number, `%Y` the year with four digits, `%H`, `%M` and `%S` are hour, minute and second. A missing date is shown as `NaT`, "not a time". February 31 does not exist, so with `errors="coerce"` it becomes a gap that you can list.

Numbers such as 1767225600 are seconds since 1970. Read them with `pd.to_datetime(s, unit="s")`.

### Take a date apart

The accessor `.dt` works on the whole column.

```python
import pandas as pd

orders = pd.DataFrame({"at": pd.to_datetime(
    ["2026-03-06 09:15", "2026-03-07 18:40", "2026-12-31 23:59"]
)})
orders["day_name"] = orders["at"].dt.day_name()
orders["weekend"] = orders["at"].dt.day_of_week >= 5
orders["hour"] = orders["at"].dt.hour
orders["month"] = orders["at"].dt.to_period("M")
orders["date"] = orders["at"].dt.normalize()
print(orders.drop(columns="at"))
```

Output:
```text
   day_name  weekend  hour    month       date
0    Friday    False     9  2026-03 2026-03-06
1  Saturday     True    18  2026-03 2026-03-07
2  Thursday    False    23  2026-12 2026-12-31
```

`day_of_week` counts from Monday as 0. The older name `dayofweek` still works and is deprecated since pandas 3.1. `normalize()` sets the time to midnight but keeps the type. `to_period("M")` gives a month as one value, such as `2026-03`. Do not use `dt.month` alone for a report over more than one year: it puts March 2025 and March 2026 together.

### Differences and durations

Subtracting two dates gives a **Timedelta**.

```python
import pandas as pd

trips = pd.DataFrame({
    "start": pd.to_datetime(["2026-03-01 08:00", "2026-03-01 22:30"]),
    "end": pd.to_datetime(["2026-03-01 09:45", "2026-03-02 01:00"]),
})
took = trips["end"] - trips["start"]
print(took.tolist())
print("hours:", (took / pd.Timedelta(hours=1)).tolist())
print("full days:", took.dt.days.tolist())
print("seconds:", took.dt.total_seconds().tolist())
print("longer than 2 h:", (took > pd.Timedelta("2h")).tolist())
```

Output:
```text
[Timedelta('0 days 01:45:00'), Timedelta('0 days 02:30:00')]
hours: [1.75, 2.5]
full days: [0, 0]
seconds: [6300.0, 9000.0]
longer than 2 h: [False, True]
```

To get hours, divide by one hour. The attribute `dt.seconds` is a trap: it holds only the part below one day, so for 26 hours it gives 7200. Use `dt.total_seconds()`.

### Add months, not days

A month is not a fixed number of days. Use an offset:

```python
import pandas as pd

start = pd.Timestamp("2026-01-31")
print(start + pd.Timedelta(days=30))
print(start + pd.DateOffset(months=1))
print(start + pd.offsets.MonthEnd(1))
print(pd.Timestamp("2026-03-06") + pd.offsets.BusinessDay(1))
print(pd.date_range("2026-01-01", periods=3, freq="MS").strftime("%d %b").tolist())
```

Output:
```text
2026-03-02 00:00:00
2026-02-28 00:00:00
2026-02-28 00:00:00
2026-03-09 00:00:00
['01 Jan', '01 Feb', '01 Mar']
```

One month after January 31 is February 28, the last day that exists. A business day after Friday is Monday. Holidays are not known unless you give a calendar.

| Code for `freq` | Meaning |
|---|---|
| `D`, `h`, `min`, `s` | day, hour, minute, second |
| `W-MON` | week that ends on Monday |
| `MS`, `ME` | start of month, end of month |
| `QS`, `YS` | start of quarter, start of year |
| `B` | weekday |

### Compare and filter

You may compare a date column with a text: `df[df["at"] >= "2026-03-07"]`. For a range, use a half-open form: `(at >= "2026-03-01") & (at < "2026-04-01")`. The version `at <= "2026-03-31"` loses everything after midnight of the last day, because the text means `2026-03-31 00:00`.

### Exercise

A customer signed up on 2026-01-15, and the invoice date is 2026-03-10. Compute the days between the two, and the number of full months. How do you print the date as `10.03.2026`?

### Solution

```python
import pandas as pd

signup, invoice = pd.Timestamp("2026-01-15"), pd.Timestamp("2026-03-10")
months = (invoice.year - signup.year) * 12 + invoice.month - signup.month
months -= invoice.day < signup.day
print((invoice - signup).days, "days,", months, "full month")
print(invoice.strftime("%d.%m.%Y"))
```

Output:
```text
54 days, 1 full month
10.03.2026
```

The difference in calendar months is 2, but the second month is not full on the 10th, so one is subtracted. Dividing the days by 30 would only be a guess.

### Key points

- Convert with `pd.to_datetime` and an explicit format, and list what failed.
- `.dt` gives parts of the date. Use `to_period("M")` for months across years.
- Divide a duration by `pd.Timedelta(hours=1)` or use `total_seconds()`, never `dt.seconds`.
- Use `DateOffset` for months, since they have different lengths.
- Filter ranges with `>=` the start and `<` the next start.

### Questions

Question: Why should you pass a format to to_datetime?
Answer: Without it, pandas guesses from the data, and `05/03/2026` can be read as May 3 or March 5. A format removes the doubt, is faster, and fails on values that do not fit. With `errors="coerce"` I can list those values.

Question: What is wrong with `dt.seconds` for measuring long durations?
Answer: It returns only the seconds within the last incomplete day and ignores the full days. For 26 hours it gives 7200. `dt.total_seconds()` returns the whole duration.

Question: Your report for March misses the last day. What could be the reason?
Answer: The filter probably says `date <= "2026-03-31"`. That means midnight at the start of March 31, so all later times of that day are excluded. I filter with `>= "2026-03-01"` and `< "2026-04-01"`.

Question: How do you group orders by month over several years?
Answer: With `dt.to_period("M")` or by resampling to months. `dt.month` alone would mix the same month of different years.

## Resample and time zones
You have one row for each sale, at any second of the day. The report needs one number for each day. Grouping by time steps is called **resampling**, and it does something that groupby does not: it also shows the steps in which nothing happened.

### From events to days

```python
import pandas as pd

sales = pd.DataFrame({
    "at": pd.to_datetime([
        "2026-03-02 09:10", "2026-03-02 17:45", "2026-03-04 11:00",
        "2026-03-05 10:30", "2026-03-05 10:31",
    ]),
    "sum": [10, 20, 5, 7, 8],
})
daily = sales.resample("D", on="at")["sum"].agg(["sum", "count", "mean"])
print(daily)
print("groupby rows:", sales.groupby(sales["at"].dt.date)["sum"].sum().shape[0])
```

Output:
```text
            sum  count  mean
at
2026-03-02   30      2  15.0
2026-03-03    0      0   NaN
2026-03-04    5      1   5.0
2026-03-05   15      2   7.5
groupby rows: 3
```

March 3 had no sale. `resample` shows it with a sum of 0 and no mean. The groupby version skips the day. That is a real error in many reports: the mean per day is too high, because empty days are missing.

`on="at"` names the time column. If the time is the index, leave it out. The first and the last day are set by your data. If the shop was closed on the first two days of the month, they are missing, and you must add them with `reindex` over a full `date_range`.

### Edges and labels

For `resample("h")`, a value at exactly 10:00 belongs to the bin from 10:00 to 11:00, and the label is 10:00. For weekly and month-end steps, such as `W` and `ME`, the bin is closed on the right and the label is the last day. You can choose with `closed` and `label`. Write down in the report which end a label stands for.

```python
import pandas as pd

values = pd.Series(1, index=pd.date_range("2026-01-28", periods=8, freq="D"))
print(values.resample("MS").sum())
print(values.resample("ME").sum())
print(values.resample("W").sum())
```

Output:
```text
2026-01-01    4
2026-02-01    4
Freq: MS, dtype: int64
2026-01-31    4
2026-02-28    4
Freq: ME, dtype: int64
2026-02-01    5
2026-02-08    3
Freq: W-SUN, dtype: int64
```

### From few to many

Going to finer steps makes gaps, and you must say how to fill them: `ffill()` for states that stay valid, `interpolate()` for measurements, or leave the gaps. Spreading a monthly budget over days needs a division, not a fill.

To combine groups and time, chain them: `df.groupby("shop").resample("D", on="at")["sum"].sum()`. Or use `df.groupby(["shop", pd.Grouper(key="at", freq="D")])`. The second shows only the pairs of shop and day that occur, so check for missing days in each shop.

### Time zones

A time without a zone is called **naive**. `09:00` may be in Pune or in Oslo. pandas has two methods, and mixing them up shifts your data.

- `tz_localize` says in which zone a naive time was written. The clock reading stays the same.
- `tz_convert` shows an aware time in another zone. The moment stays the same, the reading changes.

```python
import pandas as pd

raw = pd.Series(pd.to_datetime(["2026-03-28 12:00", "2026-03-29 12:00"]))
utc = raw.dt.tz_localize("UTC")
oslo = utc.dt.tz_convert("Europe/Oslo")
print(oslo.dt.strftime("%d %b %H:%M %z").tolist())
print("same moment:", (oslo == utc).tolist())
print("hours between:", (oslo[1] - oslo[0]) / pd.Timedelta(hours=1))
```

Output:
```text
['28 Mar 13:00 +0100', '29 Mar 14:00 +0200']
same moment: [True, True]
hours between: 24.0
```

Oslo changed to summer time in the night to March 29. The same UTC hour is 13:00 on one day and 14:00 on the next. The difference is still 24 hours, because pandas calculates with the real moments.

The simple rule for a system: store and calculate in UTC, and convert to the local zone only for display and for questions about local days. "Sales per day" for a shop in Oslo must be resampled **after** the conversion, or sales after midnight fall into the wrong day.

A local time can be missing or double on the day of the change. `tz_localize` then raises an error, and you decide with the options `ambiguous` and `nonexistent`.

### Exercise

Two sales took place at 2026-07-01 22:30 and 2026-07-02 05:00 UTC, with the sums 4 and 6. Compute the sum per day in UTC and in the zone `Asia/Kolkata`.

### Solution

```python
import pandas as pd

sales = pd.Series(
    [4, 6], index=pd.to_datetime(["2026-07-01 22:30", "2026-07-02 05:00"], utc=True)
)
for zone in ("UTC", "Asia/Kolkata"):
    daily = sales.tz_convert(zone).resample("D").sum()
    print(zone, {f"{day:%d %b}": int(value) for day, value in daily.items()})
```

Output:
```text
UTC {'01 Jul': 4, '02 Jul': 6}
Asia/Kolkata {'02 Jul': 10}
```

In Kolkata, 22:30 UTC is already 04:00 on the next day, so both sales belong to July 2.

### Key points

- `resample` groups by time steps and also shows steps without data.
- Know which edge a bin includes and what its label means.
- `tz_localize` attaches a zone, `tz_convert` changes the display of the same moment.
- Store in UTC, and convert to local time before you group by local day.
- For finer steps, choose the filling by the meaning of the value.

### Questions

Question: What does resample do that groupby on the date does not?
Answer: It creates all time steps between the first and the last row, also those without rows. So empty days appear with a sum of 0 and averages per day are right. A plain groupby shows only days that have rows.

Question: What is the difference between tz_localize and tz_convert?
Answer: `tz_localize` gives a time without a zone its zone, and the clock reading stays. `tz_convert` takes an aware time and shows the same moment in another zone, so the reading changes.

Question: How do you compute sales per local day from UTC timestamps?
Answer: I localize the times as UTC, convert them to the zone of the shop and then resample by day. If I group first, sales near midnight fall into the wrong day.

Question: How do you make sure that a daily series has no missing days?
Answer: I build the full range with `pd.date_range(start, end, freq="D")` and call `reindex` with it. Then I decide whether the gaps mean zero or unknown and fill them or not.

## Rolling windows, shifts and growth
Daily numbers jump up and down. To see where they go, you smooth them over a week. To see growth, you compare with the day or the year before. Both look at neighbors in time, and pandas has ready tools for it.

### Rolling windows

```python
import pandas as pd

sales = pd.Series(
    [10, 12, 8, 14, 40, 12], index=pd.date_range("2026-03-01", periods=6)
)
table = pd.DataFrame({
    "sum": sales,
    "mean_3": sales.rolling(3).mean(),
    "from_1": sales.rolling(3, min_periods=1).mean().round(1),
    "median_3": sales.rolling(3).median(),
})
print(table)
```

Output:
```text
            sum     mean_3  from_1  median_3
2026-03-01   10        NaN    10.0       NaN
2026-03-02   12        NaN    11.0       NaN
2026-03-03    8  10.000000    10.0      10.0
2026-03-04   14  11.333333    11.3      12.0
2026-03-05   40  20.666667    20.7      14.0
2026-03-06   12  22.000000    22.0      14.0
```

`rolling(3)` looks at the current row and the two before it. The first two rows have no full window, so they are gaps. `min_periods=1` accepts smaller windows at the start. The value 40 lifts the mean for three days, but the median hardly moves. That makes the rolling median a good base for finding strange values.

`center=True` puts the window around the row. It looks nicer in a chart, but it uses future values, so never use it for a forecast or an alarm.

### Windows in time and windows in rows

If days are missing, `rolling(7)` means seven **rows**, which can be three weeks. With a time index you can write `rolling("7D")`. It means the last seven days, however many rows that are.

```python
import pandas as pd

visits = pd.Series(
    [1, 1, 1, 1],
    index=pd.to_datetime(["2026-03-01", "2026-03-02", "2026-03-20", "2026-03-21"]),
)
print("rows:", visits.rolling(3, min_periods=1).sum().tolist())
print("days:", visits.rolling("3D").sum().tolist())
```

Output:
```text
rows: [1.0, 2.0, 3.0, 3.0]
days: [1.0, 2.0, 1.0, 2.0]
```

### Expanding and weighted windows

- `expanding()` uses all rows from the start until now. `expanding().max()` is the record so far.
- `ewm(span=7)` gives newer values more weight, and the weight fades away smoothly. It reacts faster than a plain mean of the same length.
- `cumsum()` and `cummax()` are the short forms for running sums and maxima.

### Shift, difference and growth

```python
import pandas as pd

months = pd.DataFrame({
    "shop": ["a", "a", "a", "b", "b", "b"],
    "month": pd.PeriodIndex(["2026-01", "2026-02", "2026-03"] * 2, freq="M"),
    "sum": [100, 110, 99, 50, 0, 20],
})
by = months.groupby("shop")["sum"]
months["before"] = by.shift(1)
months["change"] = by.diff()
months["growth"] = by.pct_change().round(2)
print(months)
```

Output:
```text
  shop    month  sum  before  change  growth
0    a  2026-01  100     NaN     NaN     NaN
1    a  2026-02  110   100.0    10.0     0.1
2    a  2026-03   99   110.0   -11.0    -0.1
3    b  2026-01   50     NaN     NaN     NaN
4    b  2026-02    0    50.0   -50.0    -1.0
5    b  2026-03   20     0.0    20.0     inf
```

`shift(1)` moves the values down one row, so each row sees the one before. `diff` is the value minus the shifted value. `pct_change` divides that by the shifted value: 0.1 means 10 percent more. After a zero, the growth is infinite, shown as `inf`, so decide how to report it.

Always go through `groupby` when the table holds several shops. Without it, the first month of shop b would be compared with the last month of shop a. And sort by time first.

For a comparison with the same month last year, use `shift(12)` on complete months, or join the table with itself on year minus one. If one month is missing, `shift(12)` silently compares the wrong months. So build a full calendar first.

### Rolling within groups

`df.groupby("shop")["sum"].rolling(7).mean()` gives a result with an extra index level. To assign it as a column, use `transform`:

```python
import pandas as pd

data = pd.DataFrame({"shop": list("aaabbb"), "sum": [1, 2, 6, 10, 20, 60]})
data["mean_2"] = data.groupby("shop")["sum"].transform(
    lambda s: s.rolling(2).mean()
)
data["before_only"] = data.groupby("shop")["sum"].transform(
    lambda s: s.shift(1).rolling(2).mean()
)
print(data)
```

Output:
```text
  shop  sum  mean_2  before_only
0    a    1     NaN          NaN
1    a    2     1.5          NaN
2    a    6     4.0          1.5
3    b   10     NaN          NaN
4    b   20    15.0          NaN
5    b   60    40.0         15.0
```

The second column looks only at rows **before** the current one. If you want to predict the value of a day, or to test whether it is unusual, you must not include the day itself.

### Exercise

Mark days on which the value is more than 1.5 times the mean of the three days before: `[10, 11, 9, 10, 18, 10]`.

### Solution

```python
import pandas as pd

value = pd.Series([10, 11, 9, 10, 18, 10])
usual = value.shift(1).rolling(3).mean()
print(usual.round(2).tolist())
print("alarm at:", value.index[value > 1.5 * usual].tolist())
```

Output:
```text
[nan, nan, nan, 10.0, 10.0, 12.33]
alarm at: [4]
```

Without the shift, the 18 would be part of its own average, and the limit for that day would be higher. The day after the peak is not marked, although its average contains the peak.

### Key points

- `rolling(n)` counts rows, `rolling("7D")` counts time.
- The rolling median ignores single peaks, and the mean does not.
- `shift`, `diff` and `pct_change` compare with earlier rows, so sort first and group by item.
- Shift before rolling when the current value must not be in its own average.
- Build a complete calendar before you compare with last month or last year.

### Questions

Question: What is the difference between rolling(7) and rolling("7D")?
Answer: The first takes the last seven rows, whatever their dates. The second takes the rows of the last seven days and needs a time index. With missing days, the results differ.

Question: How do you compute month-over-month growth for each shop?
Answer: I sort by shop and month and call `groupby("shop")["sum"].pct_change()`. I first make sure that every shop has a row for each month, or a missing month would be skipped and the comparison would be wrong.

Question: Why shift before a rolling mean in an alarm rule?
Answer: Otherwise the current value is part of the average it is compared with, which hides peaks. With `shift(1)` the average contains only the past, and that is also what is known at the moment of the decision.

Question: When is a rolling mean misleading?
Answer: Near the start, where windows are incomplete, and after single extreme values, which lift the mean for the whole window. A centered window also uses future data. I use `min_periods` on purpose and compare with a rolling median.
