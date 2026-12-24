---
title: Clean data and a sound model
level: intermediate
---

## Cleaning data with Power Query
Real data has dates as text, three spellings of one city, and months as columns. If you repair it by hand, you repair it again next month. **Power Query** in Power BI records each repair as a **step** and repeats all steps at each refresh. Tableau Prep does the same with a drawing of the flow.

### Steps and the M language

You click, and Power Query writes a small program in the language **M**. You can read and change it in the advanced editor:

```powerquery
let
    Source = Csv.Document(
        File.Contents(Folder & "sales.csv"),
        [Delimiter = ";", Encoding = 65001]
    ),
    Headers = Table.PromoteHeaders(Source),
    Typed = Table.TransformColumnTypes(
        Headers,
        {{"Date", type date}, {"City", type text}, {"Amount", type number}},
        "en-GB"
    ),
    Cleaned = Table.TransformColumns(
        Typed, {{"City", each Text.Proper(Text.Trim(_)), type text}}
    ),
    Valid = Table.SelectRows(Cleaned, each [Amount] <> null)
in
    Valid
```

`let` lists the steps, and `in` says which one is the result. Each step takes the previous table and returns a new one. `each` is a short way to write a function for one row or value, and `_` is that value. `Folder` is a **parameter**, so the path is defined in one place. The text `"en-GB"` says how to read dates: 03/04/2026 is the 3rd of April here, and with `"en-US"` it is March 4. A wrong setting gives wrong dates without any error, as long as the day is 12 or less.

M is case-sensitive: `Table.SelectRows` works, and `table.selectrows` does not.

### Common repairs

| Problem | Step |
|---|---|
| Wrong type | change type, with the right locale |
| Spaces and mixed case | trim, clean, change case |
| Three spellings of one name | a small mapping table and a merge |
| Several files with the same columns | combine files from a folder, or append |
| Values from another table | merge |
| Months as columns | unpivot |
| Totals inside the data | filter these rows out |

**Append** puts tables below each other, like `UNION ALL` in SQL. **Merge** puts them next to each other by a key, like a join. A merge on a key that is not unique makes more rows, and your totals grow. Compare the number of rows before and after.

### Unpivot

Many spreadsheets have one column per month. That is good for people and bad for charts, because the month is not a field. **Unpivot** turns columns into rows:

| Product | Jan | Feb |
|---|---|---|
| Tea | 10 | 12 |
| Coffee | 7 | 9 |

| Product | Month | Amount |
|---|---|---|
| Tea | Jan | 10 |
| Tea | Feb | 12 |
| Coffee | Jan | 7 |
| Coffee | Feb | 9 |

Select the columns that stay, here Product, and choose "Unpivot other columns". Then a new month in the file is included by itself. In M it is `Table.UnpivotOtherColumns(Typed, {"Product"}, "Month", "Amount")`. In Tableau, the same action is called **pivot**, and it is available in the data source page and in Prep.

### Errors and empty values

An error in a cell, such as the text "n/a" in a number column, makes the row fail at load time. Look at the column quality bar, which shows the share of valid, wrong and empty cells. Then decide: replace, filter, or go back to the source. Do not turn missing amounts into 0 without thinking. A zero lowers the average, and an empty value does not.

### Query folding

If the source is a database, Power Query tries to translate your steps into one SQL query. This is called **query folding**. The database then filters and groups, and only the result travels to you. For a table with 50 million rows, this decides between seconds and hours.

Filters, choosing columns, simple grouping and joins usually fold. Some steps do not, for example many text functions of M or an index column. After the first step that does not fold, the following steps run on your computer. So filter rows and choose columns **early**, and check with a right click on a step: if "View native query" is available, it still folds.

> Better still, do heavy preparation in the database, in a view that others can use too. A repair that lives in one report helps only that report.

### Exercise

A file arrives each month in a folder. It has the columns Product, Region and one column per month, a last row "Total", and numbers such as "1.234,50". List the steps in order.

### Solution

1. Connect to the folder and combine the files, so next month's file is included.
2. Use the first row as headers.
3. Filter out the row where Product is "Total". Otherwise every sum is doubled.
4. Select Product and Region, and unpivot the other columns to Month and Amount.
5. Change Amount to a number with a locale that uses the comma for decimals, such as German.
6. Turn Month into a real date, for example the first day of the month.
7. Look at the column quality and compare the sum with the total in the file.

### Key points

- Power Query records steps in the language M and repeats them at each refresh.
- Set the locale when you change text into dates or numbers.
- Append stacks tables, and merge joins them and can multiply rows.
- Unpivot months into rows, so that the month becomes a field.
- Keep steps that fold first, so the database does the work.

### Questions

Question: What is query folding and why does it matter?
Answer: Power Query translates steps into a query for the source, so filtering and grouping happen in the database and less data is moved. If a step cannot be translated, the later steps run locally on all rows. I put filters and column choices early and check whether the native query is still available.

Question: What is the difference between merge and append?
Answer: Append puts rows of tables with the same columns below each other. Merge adds columns from another table by a matching key. If the key is not unique in the second table, a merge repeats rows, and sums become too large.

Question: Why would you unpivot a table with one column per month?
Answer: Because the month should be a value in a column. Then I can put it on an axis, filter it and join it to a date table. With twelve columns, each measure would need twelve sums, and a new month would break the report.

Question: When do you prepare data in the database and not in Power Query?
Answer: When several reports need it, when the amount of data is large, or when the rules are complex and need tests. Power Query fits small sources, files and the last steps for one model.

## The star schema and relationships
The way you arrange tables decides whether your numbers are right, your formulas short and your report fast. For reports, the best form is the **star schema**.

### Facts and dimensions

- A **fact table** holds events: one row per sale, per visit, per payment. It has numbers and keys, and many rows.
- A **dimension table** describes things: one row per product, customer, store or day. It has names and groups, and few rows.

```text
            Date
             |1
             |
             |*
Product 1--* Sales *--1 Store
             |*
             |
             |1
          Customer
```

The fact table is in the middle, and the dimensions stand around it like a star. The sign `1` means that the key is unique on that side, and `*` means that it may repeat.

Before anything else, write down the **grain** of the fact table: what is one row? "One product in one order" is a clear grain. If you do not know it, you cannot know whether a sum is right.

### How filters flow

In Power BI, a **relationship** connects a key column of a dimension with the fact table. When someone selects the category Tea, this filter goes from Product to Sales, from the side 1 to the side `*`. It does not go back. A list of products does not become shorter just because a store was selected, but its sales values do.

You can switch a relationship to filter in **both** directions. Do this rarely. It can create several paths between two tables, slow the model down and give surprising numbers. If one measure needs it, use the function `CROSSFILTER` only there.

### Several facts

Sales has one row per sale, and Budget has one row per product and month. If you join them, each budget row is repeated for every sale of that product:

```sql
CREATE TABLE sales (product TEXT, amount INT);
CREATE TABLE budget (product TEXT, planned INT);
INSERT INTO sales VALUES ('Tea', 50), ('Tea', 80), ('Tea', 30), ('Coffee', 90);
INSERT INTO budget VALUES ('Tea', 200), ('Coffee', 100);

SELECT SUM(amount) AS sales, SUM(planned) AS budget
FROM sales JOIN budget USING (product);

SELECT (SELECT SUM(amount) FROM sales) AS sales,
       (SELECT SUM(planned) FROM budget) AS budget;
```

Output:
```text
sales | budget
250 | 700
sales | budget
250 | 300
```

The budget of Tea was counted three times. This mistake is called a **fan-out**. The cure is not to join facts at all. Load both as tables of their own and connect each to the shared dimensions Product and Date. A selected product then filters both.

### The date table

Nearly every report needs a table with one row per day and columns for year, month, quarter and week. Power BI creates hidden date tables by itself for each date column. Turn this option off in serious models, since they take room and cannot be shared. Create one table and mark it as the date table. It needs every day of the period without gaps.

```dax
Date =
ADDCOLUMNS (
    CALENDAR ( DATE ( 2025, 1, 1 ), DATE ( 2026, 12, 31 ) ),
    "Year", YEAR ( [Date] ),
    "Month No", MONTH ( [Date] ),
    "Month", FORMAT ( [Date], "MMM" )
)
```

Month names sort by the alphabet: Apr, Aug, Dec. Tell the column Month to **sort by** Month No.

### Two dates in one fact

Sales has an order date and a delivery date. Only one relationship between two tables can be **active**. The second is inactive and is used on request:

```dax
Delivered Sales =
CALCULATE (
    [Total Sales],
    USERELATIONSHIP ( Sales[Delivery Date], 'Date'[Date] )
)
```

The other way is a second copy of the date table, called Delivery Date. It is right when users want to filter by both dates at once.

### Many to many

A customer can have several accounts, and an account several customers. Put a **bridge table** with one row per pair between them. Totals then need care, because an account with two owners counts for both, but only once in the grand total.

### How Tableau does it

In Tableau, you drag tables onto the data source page. A **relationship** (a line between the tables) says how they belong together, but does not join them yet. For each chart, Tableau chooses the tables and joins it needs and keeps each table at its own grain. So the budget is not multiplied. If you open a table and combine others **inside** it, you make a real **join**, with the danger shown above. Use relationships by default. Use a join when you want a fixed, combined table. **Blending** is an older way to combine two published sources in one chart.

### Exercise

You have one table with the columns: order id, order date, customer name, customer city, product name, category, quantity, amount. It has 5 million rows. How do you build the star, and what do you gain?

### Solution

Sales keeps order id, date, a customer key, a product key, quantity and amount. Customer gets one row per customer with name and city. Product gets one row per product with name and category. A date table is added. You gain a smaller model, because long texts are stored once and not five million times. You gain one place for corrections, such as a new city of a customer. And you can add a second fact, such as budgets or returns, on the same dimensions.

### Key points

- A fact table holds events with a clear grain, and dimensions describe them with unique keys.
- Filters flow from the 1 side to the many side, and filtering in both directions is an exception.
- Never join two fact tables. Connect both to the same dimensions.
- Use one marked date table without gaps, and sort month names by their number.
- Tableau relationships keep each table at its own grain, while joins can multiply rows.

### Questions

Question: You join sales with monthly budgets directly by product, and the budget total becomes far too large. Why?
Answer: Each budget row is repeated for every sale of that product, so it is counted many times. I keep them as two fact tables and connect both to shared dimensions such as product and date.

Question: Why is a star schema better than one wide table?
Answer: Texts are stored once, so the model is smaller. Filters and formulas are simpler, a correction is made in one place, and several fact tables can share the dimensions. One wide table can be fine for a small, simple report.

Question: What does the grain of a fact table mean?
Answer: It says what one row stands for, for example one product in one order. All numbers in the row must fit that level. If an order-level value such as shipping cost is repeated on each product row, its sum is wrong.

Question: Why should you avoid relationships that filter in both directions?
Answer: They can create several filter paths, so results depend on a path that is hard to see. They also cost speed, and they make access rules on rows harder to check. I use one direction and add the other in a single measure if it is needed.

## Stored copies, live connections and refresh
Where does the number in a chart come from at the moment you look at it? Either from a copy inside the tool, or from the source itself. This choice decides speed, freshness and cost.

### The two basic ways

| Point | Stored copy | Direct |
|---|---|---|
| Name in Power BI | Import | DirectQuery |
| Name in Tableau | Extract | Live |
| Speed | usually fast | as fast as the source |
| Freshness | the last refresh | now |
| Size | limited by memory and plan | limited by the source |
| Load on the source | only at refresh | with every click |

A stored copy is fast because the data is kept **by column** and compressed. A chart that needs two of forty columns reads only these two. With a direct connection, each visual sends at least one query. A page with ten visuals and thirty users in the morning can be three hundred queries in a minute, and a database that was built for orders may slow down for the shop itself.

### How to choose

Start with the stored copy. Choose the direct way only if one of these is true:

- decisions really depend on data that is minutes old
- the data is too large to copy, also after you have removed detail
- the data must not leave the source, or its access rules must apply for each user

"The numbers must be right" is not a reason. A copy from last night is right if the source is loaded once a night.

### Mixing

Power BI can combine both in one model, which is called a **composite model**. A typical design keeps the detail rows in the database and imports a small table with sums per day and product, called an **aggregation**. Most charts use the small table, and only a drill to single orders asks the source. Dimensions that serve both get the storage mode **Dual**.

In Microsoft Fabric, there is a third way called **Direct Lake**. The model reads files in the column format directly from the data lake, without a separate import and without a query for each visual.

A report can also have a **live connection** to a semantic model that someone has published. Then the measures are defined once, and ten reports use them. In Tableau, a **published data source** has this role.

### Refresh

A copy is filled again on a **schedule**. When the source lies inside the company network and the tool runs in the cloud, a small program stands between them: the **on-premises data gateway** for Power BI, and **Tableau Bridge** for Tableau Cloud. It opens the connection from the inside. If all reports are old on Monday morning, look at the gateway first.

Rules for a calm life:

- Schedule the refresh after the nightly load has ended, or let the load start it.
- Send the message about a failure to a team and not to one person.
- Show the time of the last refresh on the page.
- Use an account for services and not your own. When you leave, your password stops working.

### Refresh only what is new

A table with five years of sales does not change in its old part. With **incremental refresh**, Power BI splits a table into parts by date and loads only the last ones. You define two parameters named `RangeStart` and `RangeEnd`, of the type date and time, and filter with them:

```powerquery
Recent = Table.SelectRows(
    Orders,
    each [OrderTime] >= RangeStart and [OrderTime] < RangeEnd
)
```

One border has "equal", and the other does not. With `<=` on both sides, a row exactly on the border would be loaded twice. Then you set a rule such as "keep five years, refresh the last ten days". The filter must fold, or the whole table is read each time.

In Tableau, an **incremental extract** adds only rows with a new value in a column, such as an id or a date. It does not notice when old rows are changed or deleted. So plan a full refresh from time to time.

### Exercise

Three requests: (a) sales per store, loaded nightly, 20 million rows; (b) the queue of a call center, watched by a shift leader all day; (c) single payments, 4 billion rows, and most people look at monthly sums. Choose for each.

### Solution

(a) A stored copy with incremental refresh after the nightly load. (b) A direct connection, with few simple visuals and a page that refreshes itself, on a source that can carry it. Often a copy of the database for reading is used. (c) A mix: sums per month as a stored copy, and the detail direct in the source, reached only through a drill with a filter.

### Key points

- Import and extract are fast and as fresh as the last refresh, while direct connections ask the source with each click.
- Choose the stored copy unless freshness, size or access rules force you to the direct way.
- A gateway or bridge connects the cloud service with sources in the company network.
- Incremental refresh loads only the recent part and needs clear borders.

### Questions

Question: A manager wants a live connection "so the numbers are right". The data is loaded once a night. What do you advise?
Answer: A stored copy that refreshes after the nightly load. The source changes only once a day, so a live connection would show the same numbers but make every click slower and load the database. I also show the time of the last refresh on the page.

Question: What does the gateway do?
Answer: It is a program inside the company network that lets the cloud service reach local sources for refresh or direct queries. It opens the connection from the inside, so no port has to be opened from outside. If it is down, refreshes fail.

Question: What are the risks of an incremental extract in Tableau?
Answer: It only adds rows that are new by the chosen column. Changed and deleted old rows are missed, so the numbers drift away from the source. A regular full refresh corrects this.

Question: Two reports show different sales for the same month. How do you prevent this?
Answer: Both should use one shared model or published data source in which sales is defined once. Now I compare the definitions, filters, refresh times and time zones of the two. Then I move both to the shared definition.
