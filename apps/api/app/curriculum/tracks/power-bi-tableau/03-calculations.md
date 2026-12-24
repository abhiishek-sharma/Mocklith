---
title: Calculations in DAX and Tableau
level: intermediate
---

## DAX basics: columns, measures and tables
**DAX** is the formula language of Power BI. It looks like Excel formulas, and it works very differently: there are no cells. A formula works on whole columns and tables, and its result depends on the place where it is shown.

### The data for this chapter

All DAX examples use this small Sales table, with a Product table (Name, Category) and a Date table connected to it. Green tea and Black tea belong to the category Tea, and Espresso belongs to Coffee.

| Date | Product | Store | Quantity | Price |
|---|---|---|---|---|
| 2025-03-05 | Green tea | North | 10 | 5 |
| 2025-03-20 | Black tea | South | 20 | 4 |
| 2025-04-02 | Espresso | North | 10 | 9 |
| 2025-04-15 | Green tea | South | 6 | 5 |
| 2026-03-03 | Green tea | North | 12 | 5 |
| 2026-03-18 | Espresso | South | 10 | 10 |
| 2026-04-07 | Black tea | North | 10 | 5 |
| 2026-04-21 | Espresso | North | 9 | 10 |

### Three things you can define

| Kind | Calculated | Stored? | Use |
|---|---|---|---|
| Calculated column | once per row at refresh | yes, takes memory | a value to filter or group by |
| Measure | each time a visual asks | no | every number that is summed up |
| Calculated table | once at refresh | yes | date table, small helper tables |

A column for "price group" (cheap, normal, expensive) is right, because you want to put it on an axis. The sum of sales is a measure. When you are not sure, write a measure.

You always write a column with its table, `Sales[Quantity]`, and a measure without one, `[Total Sales]`. This is only a habit, but everybody follows it, and it shows at once what is what.

### Your first measures

```dax
Total Quantity = SUM ( Sales[Quantity] )

Total Sales = SUMX ( Sales, Sales[Quantity] * Sales[Price] )

Average Price = DIVIDE ( [Total Sales], [Total Quantity] )

Products Sold = DISTINCTCOUNT ( Sales[Product] )
```

`SUM` adds a column. `SUMX` is an **iterator**: it goes through the table in its first argument row by row, calculates the expression for each row, and adds the results. The amount is not in the table, so you need this. All functions that end in X work like it: `AVERAGEX`, `MINX`, `MAXX`, `COUNTX`.

`DIVIDE` returns an empty value when the divisor is zero or empty. The operator `/` would show an error or infinity. A third argument gives another result, such as 0.

In a table visual by category, the measures give:

| Category | Total Quantity | Total Sales | Average Price |
|---|---|---|---|
| Coffee | 29 | 280 | 9.66 |
| Tea | 58 | 270 | 4.66 |
| Total | 87 | 550 | 6.32 |

Look at the last line. 6.32 is not the average or the sum of the two rows above. The total is calculated again, over all sales: 550 / 87. The total row never adds up the rows. That is a common complaint about Power BI, and it is usually correct behavior.

A classic mistake is `SUM(Sales[Quantity]) * SUM(Sales[Price])`, which gives 87 * 53 = 4611. It multiplies the totals and not the rows.

### Variables

`VAR` gives a name to a part of a formula, and `RETURN` gives the result:

```dax
Price Level =
VAR Price = [Average Price]
RETURN
    SWITCH (
        TRUE (),
        ISBLANK ( Price ), BLANK (),
        Price < 5, "low",
        Price < 8, "normal",
        "high"
    )
```

`SWITCH ( TRUE (), ... )` checks conditions from top to bottom and takes the first that is true. It is easier to read than `IF` inside `IF`. A variable is calculated **once**, at the place where it is defined, and does not change afterwards. This makes formulas faster and easier to check. It also causes a trap, which you meet in the next lesson.

### Empty values

DAX has one empty value, `BLANK()`. In a sum it counts as 0, and `BLANK () = 0` is true. A visual hides a row when all its measures are blank. This is why you should not write `[Total Sales] + 0` without need: every product without sales appears then, and the visual gets slow and long.

### Looking up a value

In a calculated column of Sales, `RELATED ( 'Product'[Category] )` gets the category from the 1 side of the relationship. The other way, `RELATEDTABLE ( Sales )` in the Product table gives the sales rows of one product, for example for `COUNTROWS ( RELATEDTABLE ( Sales ) )`.

### Exercise

Each product has a unit cost in `'Product'[Cost]`: Green tea 3, Black tea 2, Espresso 6. Write the measures Total Cost and Margin %. What is the margin of Espresso?

### Solution

```dax
Total Cost =
SUMX ( Sales, Sales[Quantity] * RELATED ( 'Product'[Cost] ) )

Margin % = DIVIDE ( [Total Sales] - [Total Cost], [Total Sales] )
```

Espresso: 29 pieces cost 174, and sales are 280. So the margin is (280 - 174) / 280 = 37.9 percent. No calculated column is needed, because `SUMX` goes through the rows by itself. `RELATED` works inside `SUMX`, since at that moment there is a current row.

### Key points

- Use a calculated column for values to group or filter by, and a measure for numbers.
- `SUMX` calculates per row and then adds, while `SUM` adds one column.
- The total of a visual is calculated again over all rows and does not add up the lines.
- `DIVIDE` handles a zero, and `VAR` makes formulas clear and fast.

### Questions

Question: What is the difference between a calculated column and a measure?
Answer: A calculated column is computed per row at refresh and stored, so it takes memory and can be used on an axis or in a slicer. A measure is computed when a visual asks, for the present filters, and is not stored. Numbers that are aggregated should be measures.

Question: What is the difference between SUM and SUMX?
Answer: `SUM` adds the values of one column. `SUMX` goes through a table row by row, evaluates an expression for each row and adds the results. You need it for quantity times price, for example.

Question: Users complain that the total of the average column does not match the rows. What do you explain?
Answer: The measure is calculated again for the total over all rows, so the total average is total sales divided by total quantity. This is usually the right figure. If they really want the sum of the lines, I write a measure with an iterator over the values that are shown.

Question: Why is DIVIDE better than the slash?
Answer: It returns a blank, or a value that I choose, when the divisor is zero or empty. With the slash I get infinity or an error value, or I have to write my own check.

## Filter context and CALCULATE
This lesson is the heart of DAX. If you understand it, most other formulas follow. If you do not, you copy formulas from others and hope.

### Every cell has its own filters

A measure has no fixed value. Before it is calculated, Power BI collects all filters that apply to this place: the row and column of the visual, the slicers, the filters of the page, and clicks on other visuals. Together they are the **filter context**. The measure then sees only the rows that pass.

In a table by category, the cell for Tea has the filter "category is Tea". This filter flows over the relationship to Sales, five rows remain, and `[Total Sales]` gives 270. For the total line, the filter on category is missing, so the result is 550.

### CALCULATE changes the filters

`CALCULATE` takes an expression and then filters. It builds a new filter context and calculates the expression in it.

```dax
Tea Sales = CALCULATE ( [Total Sales], 'Product'[Category] = "Tea" )

Tea Sales Kept =
CALCULATE ( [Total Sales], KEEPFILTERS ( 'Product'[Category] = "Tea" ) )
```

In a table by category you get this:

| Category | Total Sales | Tea Sales | Tea Sales Kept |
|---|---|---|---|
| Coffee | 280 | 270 | (blank) |
| Tea | 270 | 270 | 270 |
| Total | 550 | 270 | 270 |

The number 270 in the Coffee row surprises everyone once. The rule: a filter in `CALCULATE` **replaces** an existing filter on the same column. The row said "Coffee", the formula says "Tea", and the formula wins. Filters on other columns, such as the store or the date, stay. `KEEPFILTERS` adds the new filter to the old one. Nothing is both Coffee and Tea, so the cell is empty.

### Removing filters: share of the total

For a share, you need the value of the row and the value of everything:

```dax
Share of All =
DIVIDE (
    [Total Sales],
    CALCULATE ( [Total Sales], REMOVEFILTERS ( 'Product' ) )
)
```

For Tea this is 270 / 550 = 49.1 percent. `REMOVEFILTERS` clears the filters of a table or of columns. The older form with `ALL ( 'Product' )` does the same inside `CALCULATE`.

| Function | Removes |
|---|---|
| `REMOVEFILTERS ( 'Product' )` | all filters on the table |
| `REMOVEFILTERS ( 'Product'[Name] )` | only the filter on the name, so you get the share within the category |
| `ALLEXCEPT ( 'Product', 'Product'[Category] )` | all filters on the table except the category |
| `ALLSELECTED ( 'Product' )` | the filters of rows and columns, but keeps the slicers |

The last one is for "share of what is visible". If the user selects only two categories in a slicer, the shares then add up to 100 percent. With `REMOVEFILTERS` they do not, because the bottom still holds everything.

### Row context is something else

In a calculated column and inside an iterator such as `SUMX`, there is a current row. This is the **row context**. It lets you read `Sales[Price]` of this row. It does **not** filter anything.

A test: write the calculated column `Test = SUM ( Sales[Quantity] )` in the Product table. Each product shows 87, the sum of everything. There is a current row, but no filter. With `CALCULATE ( SUM ( Sales[Quantity] ) )`, each product shows its own quantity, because `CALCULATE` turns the current row into filters. The first lesson of the next chapter explains this step in detail.

### Filters on a column or on a table

`'Product'[Category] = "Tea"` is a short form for a filter on one column. Prefer it. Some people write:

```dax
Large Slow =
CALCULATE ( [Total Sales], FILTER ( Sales, Sales[Quantity] >= 12 ) )

Large = CALCULATE ( [Total Sales], Sales[Quantity] >= 12 )
```

Both give 140 for all data (80 and 60). The first takes the whole fact table as a filter, which costs much more with millions of rows, and can give surprising results together with other filters. Use `FILTER` when the condition needs a measure, and then over a small table: `FILTER ( VALUES ( 'Product'[Name] ), [Total Sales] > 135 )`.

### The trap with variables

```dax
Wrong Tea =
VAR Amount = [Total Sales]
RETURN
    CALCULATE ( Amount, 'Product'[Category] = "Tea" )
```

This returns the same as `[Total Sales]`. The variable was calculated before `CALCULATE` changed the filters, and it is now a finished number. Put the measure itself into `CALCULATE`.

### Exercise

A matrix shows Category and, below it, the product names. Write a measure with the share of each product **within its category**. What does it show for Green tea?

### Solution

```dax
Share in Category =
DIVIDE (
    [Total Sales],
    CALCULATE ( [Total Sales], REMOVEFILTERS ( 'Product'[Name] ) )
)
```

Green tea has 140, and Tea has 270, so the result is 51.9 percent. In the cell, two filters apply: the category and the name. The formula removes only the name, so the category stays. In the line of the category itself, the result is 100 percent.

### Key points

- The filter context is everything that filters a cell: rows, columns, slicers and page filters.
- A filter in `CALCULATE` replaces a filter on the same column, and `KEEPFILTERS` combines them.
- `REMOVEFILTERS` gives the total for a share, and `ALLSELECTED` respects the slicers.
- A row context lets you read the current row, and it does not filter.
- A variable keeps its value, so `CALCULATE` cannot change it.

### Questions

Question: What does CALCULATE do?
Answer: It evaluates an expression in a changed filter context. Its filter arguments replace existing filters on the same columns, or remove them with functions such as `REMOVEFILTERS`. Inside a row context, it also turns the current row into filters.

Question: In a table with one row per category, a measure with the filter category = "Tea" shows the same number in each row. Why?
Answer: The filter in `CALCULATE` replaces the filter that comes from the row, since both are on the same column. With `KEEPFILTERS`, both apply, and only the Tea row has a value.

Question: What is the difference between REMOVEFILTERS and ALLSELECTED for a share?
Answer: `REMOVEFILTERS` ignores the slicers on these columns too, so the share is of everything. `ALLSELECTED` ignores only the grouping in the visual and keeps what the user selected outside. The visible shares then add up to 100 percent.

Question: Why is it a poor habit to filter a whole fact table inside CALCULATE?
Answer: The engine must build a filter from many rows and columns, which is slow. It also filters more columns than intended, which can change results. A condition on a single column is faster and clearer.

## Time comparisons, running totals and ranks in DAX
"How are we doing compared with last year?" is the most common question about any number. DAX has special functions for it, and they need the date table from the lesson about the star schema: one row per day, no gaps, marked as date table, and used on the axis.

### The same period last year

```dax
Sales LY =
CALCULATE ( [Total Sales], SAMEPERIODLASTYEAR ( 'Date'[Date] ) )

Growth % =
VAR Before = [Sales LY]
RETURN
    DIVIDE ( [Total Sales] - Before, Before )
```

| Month in 2026 | Total Sales | Sales LY | Growth % |
|---|---|---|---|
| Mar | 160 | 130 | 23.1 |
| Apr | 140 | 120 | 16.7 |
| Total 2026 | 300 | 250 | 20.0 |

`SAMEPERIODLASTYEAR` takes the dates that are visible in the present context, for example all days of March 2026, and returns the same days one year before. `CALCULATE` uses this list as the new date filter. This is the pattern of all time functions: they return **a set of dates**.

`DATEADD ( 'Date'[Date], -1, MONTH )` moves by one month. For other steps, change the number and the unit.

### Unfair comparisons

Today is April 21, and the visual shows the whole year 2026. `Sales LY` takes all of 2025, with twelve months, against not even four. Growth looks terrible. Compare only days that have passed. A simple way is a column in the date table, `Is Past = 'Date'[Date] <= MAX ( Sales[Date] )`, and a filter on it. Always ask whether the last month in a chart is complete.

### Year to date

```dax
Sales YTD = CALCULATE ( [Total Sales], DATESYTD ( 'Date'[Date] ) )
```

For April 2026 it gives 300, March and April together. In May, June and later months, the line stays flat at 300 up to December, although nothing has happened yet. Return a blank for the future:

```dax
Sales YTD Shown =
VAR LastSale = CALCULATE ( MAX ( Sales[Date] ), REMOVEFILTERS () )
RETURN
    IF ( MIN ( 'Date'[Date] ) <= LastSale, [Sales YTD] )
```

If the business year ends in June, write `DATESYTD ( 'Date'[Date], "6/30" )`.

### Moving windows and running totals

For a smooth line, sum up the last three months:

```dax
Sales 3 Months =
CALCULATE (
    [Total Sales],
    DATESINPERIOD ( 'Date'[Date], MAX ( 'Date'[Date] ), -3, MONTH )
)
```

A total since the beginning needs no special function, only filters:

```dax
Running Total =
VAR LastDay = MAX ( 'Date'[Date] )
RETURN
    CALCULATE (
        [Total Sales],
        REMOVEFILTERS ( 'Date' ),
        'Date'[Date] <= LastDay
    )
```

Here the variable helps. `LastDay` is calculated first, with the month of the row still active. Then the date filters are removed, and a new one is set up to that day. For April 2025 you get 250, for March 2026 410, and for April 2026 550.

### Ranks

```dax
Product Rank =
IF (
    ISINSCOPE ( 'Product'[Name] ),
    RANKX ( ALL ( 'Product'[Name] ), [Total Sales] )
)
```

`RANKX` goes through the list of all product names, calculates the measure for each, and says which place the current value has: Espresso 1 (280), Green tea 2 (140), Black tea 3 (130). `ALL` is needed. Without it, the list would contain only the product of the row, and each product would be number 1. `ISINSCOPE` hides the rank in the total line.

If the product name has a filter from the category too, `ALL ( 'Product'[Name] )` removes only the filter on the name. So in a matrix with categories, the rank is within the category.

To show the best ten, use the filter "Top N" of the visual. In a measure, `TOPN` returns a table:

```dax
Sales of Best Two =
CALCULATE (
    [Total Sales],
    TOPN ( 2, ALL ( 'Product'[Name] ), [Total Sales] )
)
```

The result is 420. When two values are equal at the border, `TOPN` returns both, so you may get more rows than you asked for.

### Easier ways inside one visual

Newer versions have **visual calculations**. They work on the numbers that are already in one visual, with functions such as `RUNNINGSUM` and `PREVIOUS`. They are short and quick to write. They live only in that visual, so shared numbers still belong in measures.

### Exercise

Write a measure with the change from the previous month in absolute numbers. It must be empty if one of the two months has no sales. Which value does April 2026 show?

### Solution

```dax
Change to Last Month =
VAR Now = [Total Sales]
VAR Before =
    CALCULATE ( [Total Sales], DATEADD ( 'Date'[Date], -1, MONTH ) )
RETURN
    IF ( NOT ISBLANK ( Now ) && NOT ISBLANK ( Before ), Now - Before )
```

April 2026 shows 140 - 160 = -20. March 2026 is empty, because February 2026 has no sales. Without the check, March would show +160, which looks like strong growth.

### Key points

- Time functions return a set of dates, and `CALCULATE` uses it as a filter.
- They need a complete, marked date table.
- Compare only periods of equal length, and hide values for the future.
- `RANKX` needs `ALL` around the list, or every row is number one.

### Questions

Question: What does a date table need so that time functions work?
Answer: One row per day without gaps, over full years, with a column of the type date that is unique. It is marked as the date table and connected to the facts, and the visuals use its columns. With gaps, comparisons such as last year can miss days.

Question: Your measure for year over year growth shows minus 65 percent for the current year. What is probably wrong?
Answer: The current year is not finished, but the measure compares it with the whole last year. I limit both to the days up to the last sale, for example with a column in the date table that marks past days.

Question: RANKX returns 1 for every product. Why?
Answer: The table in the first argument is filtered by the current row, so it has only one product. With `ALL`, or with `ALLSELECTED` when slicers should count, the measure is compared with all products.

Question: How do you write a running total?
Answer: I store the last visible date in a variable, remove the filters of the date table in `CALCULATE`, and set a new filter for all dates up to that day. If it should start again each year, `DATESYTD` does that.

## Tableau calculations and table calculations
In Tableau, you write formulas in **calculated fields**. The language is simpler than DAX. The difficult question is not how to write a formula, but **where** it is calculated. There are three places.

| Kind | Where | Example |
|---|---|---|
| Row level | for each row of the data | `[Quantity] * [Price]` |
| Aggregate | for each group in the view | `SUM([Profit]) / SUM([Sales])` |
| Table calculation | on the results in the view | `RUNNING_SUM(SUM([Sales]))` |

The first two are sent to the data source. Table calculations are done by Tableau afterwards.

### Row level and aggregate

```text
Amount          [Quantity] * [Price]

Margin          SUM([Profit]) / SUM([Sales])

Size of order   IF [Amount] >= 100 THEN "large"
                ELSEIF [Amount] >= 50 THEN "medium"
                ELSE "small" END

Days to ship    DATEDIFF('day', [Order Date], [Ship Date])

Month           DATETRUNC('month', [Order Date])
```

You cannot mix the two levels. `[Sales] / SUM([Sales])` gives the error "Cannot mix aggregate and non-aggregate arguments", because one side has a value per row and the other a value per group. Either both sides are aggregated, or you need a level of detail expression, which is the next lesson.

When you drag the field Margin into a view, the pill shows `AGG(Margin)`. It means that the formula contains its own aggregation.

Be careful with `[Profit] / [Sales]` without `SUM`. Tableau calculates the ratio for each row and then adds up the ratios. This is the trap from the first lesson, and the chart gives no warning.

### Useful functions

| Function | Does |
|---|---|
| `ZN(x)` | turns an empty value into 0 |
| `IFNULL(x, y)` | takes y if x is empty |
| `COUNTD([Customer])` | counts different values |
| `CONTAINS`, `LEFT`, `SPLIT` | work with text |
| `DATEPART`, `DATETRUNC`, `DATEADD` | work with dates |
| `ATTR(x)` | returns the value if it is the same in the whole group, and `*` if not |

`DATEPART('month', d)` gives a number from 1 to 12, so all Marches fall together. `DATETRUNC('month', d)` gives the first day of the month, so each year stays separate.

### Parameters

A **parameter** is one value that the user can choose: a number, a text or a date. By itself it does nothing. A calculated field uses it:

```text
Chosen measure   CASE [Show]
                   WHEN "Sales" THEN SUM([Sales])
                   WHEN "Profit" THEN SUM([Profit])
                 END
```

A filter removes rows. A parameter feeds a formula. Power BI has similar tools: numeric parameters and field parameters.

### Table calculations

They work on the table that you see. These are monthly sales:

| Month | Sales | Running sum | Difference |
|---|---|---|---|
| Jan | 40 | 40 | (none) |
| Feb | 60 | 100 | 20 |
| Mar | 50 | 150 | -10 |

```text
Running sum     RUNNING_SUM(SUM([Sales]))
Difference      SUM([Sales]) - LOOKUP(SUM([Sales]), -1)
Share           SUM([Sales]) / TOTAL(SUM([Sales]))
Rank            RANK(SUM([Sales]))
Moving average  WINDOW_AVG(SUM([Sales]), -2, 0)
```

`LOOKUP(..., -1)` reads the value one place before. The last formula takes the present place and the two before it.

### The direction

A table calculation needs to know along which fields it runs. This is set under "Compute using". Two words describe it:

- **Addressing**: the dimensions along which it moves, for example the months.
- **Partitioning**: the dimensions for which it starts again, for example each region.

With regions as rows and months as columns, "Table (across)" runs along the months and starts again for each region. If you later add another field to the view, "Table (across)" can suddenly mean something else. So choose **Specific Dimensions** and mark the fields by name. Most wrong table calculations are right formulas with the wrong direction.

### Filters and table calculations

If you filter out January, the running sum starts in February, because the row is gone before the calculation. If you want to hide January but still count it, filter with a table calculation, for example `LOOKUP(MIN([Month]), 0)`. Such a filter acts last, so it only hides marks.

### Exercise

A view has the regions as rows and months as columns. You want the share of each region **per month**. Which formula do you use, and how is it computed? How do you check it?

### Solution

`SUM([Sales]) / TOTAL(SUM([Sales]))`, computed using Region. Region is the addressing field, so the total runs down over all regions, and Month is the partition, so it starts again for each month. Check: each month must add up to 100 percent. If each region adds up to 100 percent across the months, the direction is wrong.

### Key points

- Row level formulas run per row, aggregates per group, and table calculations on the finished view.
- Write ratios as `SUM(...) / SUM(...)`.
- A parameter is a single value for a formula and does not filter by itself.
- Set the direction of a table calculation with specific dimensions, and check it with a total.

### Questions

Question: What does the error about mixing aggregate and non-aggregate arguments mean?
Answer: One part of the formula has a value for each row and another part has one for each group. Tableau cannot combine the two levels. I aggregate both sides, or use a level of detail expression that gives the total as a value for each row.

Question: What is the difference between a filter and a parameter?
Answer: A filter removes rows or marks from the view. A parameter holds one value and changes nothing until a formula, a reference line or a filter uses it. One parameter can control several sheets, even with different data sources.

Question: A running total starts again in each region, but you want one total over everything. What do you change?
Answer: The settings of the table calculation. Region is part of the partitioning now. I add it to the addressing fields, so the calculation runs through all regions and months in the order that I set.

Question: Why does a table calculation change when a user applies a filter?
Answer: It works on the marks that remain after normal filters. If months are filtered out, they are not part of the running sum or the total. To hide marks and still count them, the filter itself has to be a table calculation, because that one runs last.

## Level of detail expressions and the order of operations
A chart shows sales by month. You want to color the bars by the month in which each customer bought **for the first time**. The view works per month, but the first purchase is a fact about a customer. A **level of detail expression**, short LOD, calculates at a level that you name, whatever the view shows.

### FIXED

```text
First order      { FIXED [Customer] : MIN([Order Date]) }
Customer sales   { FIXED [Customer] : SUM([Sales]) }
All sales        { FIXED : SUM([Sales]) }
```

Read the first as: for each customer, the earliest order date. The result is attached to every row of this customer, so you can use it like a normal field. If you know SQL, it is a grouped subquery that is joined back:

```sql
CREATE TABLE orders (customer TEXT, region TEXT, month TEXT, sales INT);
INSERT INTO orders VALUES
  ('Ada', 'North', '2026-01', 100), ('Ada', 'North', '2026-03', 50),
  ('Ben', 'South', '2026-01', 200), ('Ben', 'South', '2026-04', 40),
  ('Cem', 'North', '2026-03', 30);

SELECT o.month, f.first_month, SUM(o.sales) AS sales
FROM orders o
JOIN (SELECT customer, MIN(month) AS first_month
      FROM orders GROUP BY customer) f USING (customer)
GROUP BY o.month, f.first_month
ORDER BY o.month, f.first_month;
```

Output:
```text
month | first_month | sales
2026-01 | 2026-01 | 300
2026-03 | 2026-01 | 50
2026-03 | 2026-03 | 30
2026-04 | 2026-01 | 40
```

In March, 50 came from people who first bought in January, and 30 from new customers. This is called a **cohort** analysis.

### INCLUDE and EXCLUDE

These two start from the view.

- `INCLUDE` adds a dimension that is not in the view. The result is more detailed, and the view then aggregates it.
- `EXCLUDE` removes a dimension that is in the view. The result is coarser.

"Average sales per customer" is a good case for `INCLUDE`:

```text
AVG({ INCLUDE [Customer] : SUM([Sales]) })
```

| Region | Average of the rows | Average per customer |
|---|---|---|
| North | 60 | 90 |
| South | 120 | 240 |

In the north, Ada has 150 and Cem 30, so the average customer has 90. A plain `AVG([Sales])` gives 60, the average of three orders. Both are correct answers to different questions.

With `EXCLUDE`, a bar chart by region and month can show the total of the region next to each month: `{ EXCLUDE [Month] : SUM([Sales]) }`.

### The order of operations

Tableau works through its steps in a fixed order. This list explains most "wrong" numbers:

1. Extract filters
2. Data source filters
3. **Context filters**
4. **FIXED** expressions, Top N filters and sets
5. **Dimension filters**
6. INCLUDE and EXCLUDE expressions
7. Measure filters
8. Table calculations, and then filters on them

`FIXED` comes **before** ordinary dimension filters. So a filter on the region does not change `{ FIXED : SUM([Sales]) }`. Sometimes this is what you want: the share of the region in **all** sales. The formula is `SUM([Sales]) / MIN({ FIXED : SUM([Sales]) })`. `MIN` only picks the one value that is the same in each row. With `SUM`, it would be added once per row.

If the filter should count first, right-click it and add it to the **context**. Then it moves to step 3.

The same list explains a Top 10 filter that shows only four customers: the ten best of all regions are chosen in step 4, and then the region filter in step 5 removes six. Put the region into the context, and you get the ten best of the region.

### When to use which

| Need | Use |
|---|---|
| a value per customer, independent of the view | `FIXED` |
| running sum, rank, difference to the previous mark | table calculation |
| average of something finer than the view | `INCLUDE` |
| compare a part with its group in the view | `EXCLUDE`, or a table calculation |

An LOD is calculated in the data source and can be used as a dimension, for example as a histogram: how many customers have 1, 2 or 3 orders? A table calculation cannot do this.

Many `FIXED` expressions over many rows are slow, since each is a subquery. If ten sheets use the first order date, calculate it once in the database or in Prep.

### In Power BI

The same questions are answered there with `CALCULATE` and iterators. "Average per customer" is `AVERAGEX ( VALUES ( Customer[Name] ), [Total Sales] )`. `{ FIXED : SUM([Sales]) }` is like `CALCULATE ( [Total Sales], REMOVEFILTERS () )`, except that context filters and data source filters still apply in Tableau.

### Exercise

You want a bar chart: the number of customers by their number of orders. Write the formula, and say what goes on the axes. What does it show for the table above?

### Solution

`Orders per customer` is `{ FIXED [Customer] : COUNT([Order Date]) }`. Turn the field into a dimension and put it on Columns, and put `COUNTD([Customer])` on Rows. One customer (Cem) has 1 order, and two (Ada and Ben) have 2. If a date filter should count, add it to the context. Otherwise the formula counts all orders of each customer.

### Key points

- `FIXED` calculates for the named dimensions, `INCLUDE` adds to the view, and `EXCLUDE` takes away.
- `FIXED` runs before ordinary dimension filters, so use a context filter if the filter should apply.
- Table calculations run last, on the marks in the view.
- An LOD result can be used as a dimension, for example for cohorts and histograms.

### Questions

Question: You filter the view to one region, but a FIXED total still shows all regions. Why, and how do you change it?
Answer: `FIXED` expressions are calculated before ordinary dimension filters. I make the region filter a context filter, which runs earlier, or add region to the `FIXED` dimensions.

Question: When do you use an LOD expression and when a table calculation?
Answer: An LOD calculates at a level that I name, in the data source, and its result can be a dimension. A table calculation works on the numbers in the view, which fits running sums, ranks and differences between neighbors. If the needed detail is not in the view, only an LOD helps.

Question: A Top 10 filter shows fewer than ten customers after you filter by region. Explain.
Answer: The Top 10 is chosen over all regions before the region filter acts, so some of the ten fall away. If the region filter is added to the context, it is applied first, and the ten best customers of that region appear.

Question: How do you show the average sales per customer by region?
Answer: With `AVG({ INCLUDE [Customer] : SUM([Sales]) })` and region in the view. It first adds up the sales of each customer and then takes the average of these sums. A plain average would be per order row.
