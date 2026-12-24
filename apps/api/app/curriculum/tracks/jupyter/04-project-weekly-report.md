---
title: Project, a weekly report that runs itself
level: advanced
---

## Project: build a report others can trust
A small chain of three shops wants a sales report each Monday: the total, the change from the week before, and which shop needs attention. Today somebody copies numbers by hand. You will build a notebook that anyone can read, that checks its data, and that runs without a click.

### Plan before the first cell

The reader is the owner. The questions are "how much did we sell, is it better or worse, and where should I look?". The answer must be at the top. So the page has this structure:

```text
1. Title and summary sentence     (made from the data)
2. Settings                       (cell with the tag parameters)
3. Load and check
4. Totals per shop and change
5. What to look at
6. Notes: source, limits, versions
```

Files: `src/shopreport/core.py` for the functions, `tests/test_core.py`, `notebooks/weekly.ipynb`, and a `requirements.txt` with fixed versions.

### Start in the notebook, then move the functions

You first try out ideas in cells. When a step has settled, it becomes a function in `core.py`. Here are the functions with a small table to try them:

```python
import pandas as pd


def check(sales, week):
    problems = []
    if sales.duplicated(["shop", "week", "day"]).any():
        problems.append("a shop has two rows for one day")
    if (sales["amount"] < 0).any():
        problems.append("negative amounts")
    days = sales[sales["week"] == week].groupby("shop")["day"].nunique()
    for shop in sorted(sales["shop"].unique()):
        if days.get(shop, 0) < 6:
            problems.append(f"{shop}: only {days.get(shop, 0)} of 6 days")
    return problems


def compare(sales, week):
    totals = sales.pivot_table(
        index="shop", columns="week", values="amount", aggfunc="sum"
    )
    table = totals[[week - 1, week]].set_axis(["before", "now"], axis=1)
    return table.assign(change=table["now"] / table["before"] - 1)


rows = []
for week, factor in ((13, 1.0), (14, 1.05)):
    for day in range(1, 7):
        rows.append((week, day, "center", 1000 * factor))
        rows.append((week, day, "harbor", 600 * (2 - factor * 1.1)))
        if not (week == 14 and day == 6):
            rows.append((week, day, "station", 400.0))
sales = pd.DataFrame(rows, columns=["week", "day", "shop", "amount"])
print(check(sales, 14))
print(compare(sales, 14).round(2))
```

Output:
```text
['station: only 5 of 6 days']
         before     now  change
shop
center   6000.0  6300.0    0.05
harbor   3240.0  3042.0   -0.06
station  2400.0  2000.0   -0.17
```

"station" seems to have lost 17 percent. The check tells the true story: one day is missing. Without the check, the owner would call the wrong shop manager. This is why the check comes before the numbers.

### A summary that writes itself

Do not type numbers into text. They would be wrong next week. Build the sentence from the table:

```python
import pandas as pd


def summary(table, week, problems):
    now, before = table["now"].sum(), table["before"].sum()
    change = now / before - 1
    word = "up" if change > 0 else "down"
    text = f"**Week {week}: {now:,.0f} euros, {word} {abs(change):.1%}.**"
    weak = table[table["change"] < -0.05].index.tolist()
    if weak:
        text += f" Look at: {', '.join(weak)}."
    if problems:
        text += f" Careful, {len(problems)} data problem(s), see below."
    return text


table = pd.DataFrame(
    {"before": [6000.0, 3240.0, 2400.0], "now": [6300.0, 3042.0, 2000.0]},
    index=["center", "harbor", "station"],
)
table["change"] = table["now"] / table["before"] - 1
print(summary(table, 14, []))
print(summary(table, 14, ["station: only 5 of 6 days"]))
```

Output:
```text
**Week 14: 11,342 euros, down 2.6%.** Look at: harbor, station.
**Week 14: 11,342 euros, down 2.6%.** Look at: harbor, station. Careful, 1 data problem(s), see below.
```

In the notebook, `display(Markdown(summary(...)))` shows it as formatted text. The text must stand at the top although the data is loaded further down. The simple solution is to load and calculate in the first code cell and to show details later.

### The notebook itself

After the move, the notebook has few and short cells:

```text
[1] tag: parameters
    WEEK = 14
    SOURCE = "data/sales.csv"

[2] import pandas as pd
    from IPython.display import Markdown, display
    from shopreport.core import check, compare, summary
    sales = pd.read_csv(SOURCE)
    problems = check(sales, WEEK)
    table = compare(sales, WEEK)
    display(Markdown(summary(table, WEEK, problems)))

[3] display(table.style.format(
        {"before": "{:,.0f}", "now": "{:,.0f}", "change": "{:+.1%}"}))

[4] ax = table[["before", "now"]].plot.bar(title="Sales per shop, euros");

[5] for line in problems:
        display(Markdown(f"- {line}"))
```

### Run it each Monday

```bash
#!/usr/bin/env bash
set -euo pipefail
week="$1"
papermill notebooks/weekly.ipynb "out/week-$week.ipynb" -p WEEK "$week"
jupyter nbconvert --to html --no-input "out/week-$week.ipynb"
```

`set -e` stops the script at the first error, so no half report goes out. A scheduler starts it on Monday at 6. The finished notebook stays in `out/` as a record: it shows which data and versions made the numbers.

### Missing data: stop or go on?

Decide it on purpose. A missing file or a missing column should stop the run, because every number would be wrong. One missing day is worth a warning, since the rest of the report is still useful. Write this decision into the notes at the end of the report.

### Exercise

In week 1 of the year the function `compare` fails, because week 0 does not exist. Explain, and suggest a better design.

### Solution

Week numbers start again each year, so `week - 1` is wrong in the first week, and totals of different years would be mixed too. Use dates: the parameter is the Monday of the week as a date, for example `2026-04-06`. The week before starts seven days earlier, whatever the year. In the data, compute the Monday of each row with `day - pd.to_timedelta(day.dt.day_of_week, unit="D")` and group by it. Then nothing special happens at the turn of the year.

### Key points

- Decide the reader, the questions and the structure before you write cells.
- Checks come first and appear in the report.
- Build sentences from data, never type numbers into text.
- Functions live in a module with tests; the notebook has a few short cells.
- One script runs, exports and stops on errors.

### Questions

Question: Why show data problems in the report and not only in a log?
Answer: The reader makes decisions from the numbers. If a day is missing for one shop, its drop in sales is not real. A visible warning next to the summary prevents a wrong decision, while a log is read only by the person who looks after the system.

Question: Which parts of a report project are tested, and how?
Answer: The functions for checks, comparison and text are tested with small tables whose results I know, including missing days and doubles. The notebook is run once from top to bottom in the build with sample data. The look of a chart is checked by eye.

Question: Why keep the executed notebook as well as the HTML file?
Answer: The HTML is for readers. The executed notebook holds the parameters, the code and all outputs of that run, so a question in three months about how a number was made can be answered.
