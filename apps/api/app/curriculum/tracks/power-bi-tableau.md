---
title: Power BI and Tableau
group: data
summary: Build dashboards on a sound data model with calculations you can trust.
aliases: Power BI, PowerBI, Tableau, DAX, Power Query
---

# Basic

## Dimensions and measures
Both tools build charts from two kinds of field. A dimension describes, such as city, product or month, and splits the data into groups. A measure is a number that is combined for each group, such as the sum of sales. The same total changes with the dimensions on the chart, because it is calculated again for each group. Common mistakes come from the wrong combination. An id stored as a number should not be summed, and an average of averages is wrong when the groups differ in size. For a ratio such as profit margin, divide the sums. Do not add up or average the ratio of each row.

```python
orders = [("A", 10, 100), ("B", 90, 300)]  # shop, profit, sales

average_of_ratios = sum(p / s for _, p, s in orders) / len(orders)
ratio_of_sums = sum(p for _, p, _ in orders) / sum(s for _, _, s in orders)
print(f"{average_of_ratios:.0%}")
print(f"{ratio_of_sums:.0%}")
```

Output:
```text
20%
25%
```

Question: Why is the average of each shop's margin not the margin of the whole company?
Answer: It gives a small shop the same weight as a large one. The company's margin is total profit divided by total sales, so large shops count for more.

## Choosing a chart that answers the question
Start from the question and not from the chart menu. To compare categories, use bars, sorted by size. For change over time, use a line. To see whether two numbers move together, use a scatter plot. For one key figure, show the number and what to compare it with, such as last month or the target. Bars must start at zero, because people compare their lengths, while a line may use a shorter axis if it is labeled. Pie charts are hard to read beyond a few slices. Do not use color alone to carry meaning, since some readers cannot tell red from green. Put the main message in the title and keep one screen for one purpose.

Question: Why should a bar chart start at zero when a line chart does not always have to?
Answer: Readers judge bars by their length, so a cut axis makes small differences look large. In a line chart they follow the slope, so a shorter, clearly labeled axis can be acceptable.

# Intermediate

## A star schema under the report
Reports work best on a star schema. A fact table holds events with numbers and keys, such as one row per sale. Dimension tables around it describe things, such as product, customer and date. Filters flow from the dimensions to the facts. One very wide table can work for a small report, but it repeats text and makes totals from two kinds of event, such as sales and budgets, hard to combine. Never join two fact tables directly, because rows multiply and totals grow. Connect both to the same dimensions. In Power BI, use one to many relationships that filter in a single direction, and add a proper date table. In Tableau, relationships between tables keep each at its own level of detail.

```sql
CREATE TABLE fact_sales (
  date_key    DATE NOT NULL,
  product_key INT NOT NULL,
  store_key   INT NOT NULL,
  quantity    INT NOT NULL,
  amount      DECIMAL(12, 2) NOT NULL
);

CREATE TABLE dim_product (
  product_key INT PRIMARY KEY,
  name        VARCHAR(100) NOT NULL,
  category    VARCHAR(50) NOT NULL
);
```

Question: You join sales with monthly budgets directly by product, and the budget total becomes far too large. Why?
Answer: Each budget row is repeated for every sale of that product, so it is counted many times. Keep them as two fact tables and connect both to shared dimensions such as product and month.

## Stored copies and live connections
You can store a copy of the data in the tool or ask the source each time. The copy is called import mode in Power BI and an extract in Tableau. It is usually fast, because the data is compressed and stored by column, but it is only as fresh as the last refresh. DirectQuery and live connections show current data, but every click sends queries to the source, so a slow database makes a slow dashboard, and many users can overload it. Choose the stored copy unless you need data that is minutes old, the data is too large to copy, or access rules must be enforced in the source. For large copies, refresh only the new part.

Question: A manager wants a live connection "so the numbers are right". The data is loaded once a night. What do you advise?
Answer: Use a stored copy that refreshes after the nightly load. The source changes only once a day, so a live connection would show the same numbers but make every click slower and load the database.

# Advanced

## Filter context and calculate in DAX
In Power BI, a measure has no fixed value. It is calculated in a filter context: the slicers, rows and columns that apply to one cell. `CALCULATE` runs an expression in a changed context, which is how you get a share of the total or last year's value. A row context is different. It exists in calculated columns and in functions such as `SUMX`, which go row by row, and it does not filter other tables by itself. Placing a measure inside such a loop turns each row into a filter, called context transition, which can be slow and can double count when rows are not unique. A plain filter on a column inside `CALCULATE` replaces any existing filter on that column. Use `KEEPFILTERS` if both should apply.

```dax
Sales = SUM ( fact_sales[amount] )

Share of Category =
DIVIDE (
    [Sales],
    CALCULATE ( [Sales], REMOVEFILTERS ( dim_product[name] ) )
)
```

Question: In a table with one row per product, why does the plain Sales measure show a different number in each row?
Answer: Each row adds a filter for its product, and the measure is calculated within that filter context. To compare with all products, CALCULATE has to remove that filter.

## Level of detail expressions in Tableau
A normal calculation in Tableau is made at the level of the dimensions in the view. Sometimes you need another level, such as each customer's first order date in a chart by month. A level of detail expression sets it. `FIXED` uses exactly the dimensions you name, `INCLUDE` adds some to the view, and `EXCLUDE` removes some. The usual surprise is the order of filters: `FIXED` is calculated before ordinary dimension filters, so a filter on region may not change it. Make that filter a context filter if it should apply first. Table calculations are different again. They run last, on the numbers already in the view, so they are right for running totals and ranks.

```text
First order:
{ FIXED [Customer ID] : MIN([Order Date]) }

Share of all sales:
SUM([Sales]) / MIN({ FIXED : SUM([Sales]) })
```

Question: You filter the view to one region, but a FIXED total still shows all regions. Why, and how do you change it?
Answer: FIXED expressions are calculated before ordinary dimension filters are applied. Make the region filter a context filter, which runs earlier, or add region to the FIXED dimensions.
