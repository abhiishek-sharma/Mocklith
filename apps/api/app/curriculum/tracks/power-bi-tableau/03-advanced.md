---
title: In depth
level: advanced
---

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

### Key points

- Each row adds a filter for its product, and the measure is calculated within that filter context.

### Questions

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

### Key points

- FIXED expressions are calculated before ordinary dimension filters are applied.

### Questions

Question: You filter the view to one region, but a FIXED total still shows all regions. Why, and how do you change it?
Answer: FIXED expressions are calculated before ordinary dimension filters are applied. Make the region filter a context filter, which runs earlier, or add region to the FIXED dimensions.
