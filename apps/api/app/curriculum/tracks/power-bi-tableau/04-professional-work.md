---
title: Professional models, pages and a project
level: advanced
---

## Context transition and harder DAX patterns
Two kinds of context exist in DAX: the filter context, which selects rows, and the row context, which is the current row of an iterator or a calculated column. This lesson is about the moment when one becomes the other.

### Context transition

When `CALCULATE` runs inside a row context, it turns the values of the current row into filters. This step is called **context transition**. And there is one more rule that you must know: a **measure** that is used in a formula is always wrapped in an invisible `CALCULATE`.

```dax
Average per Product =
AVERAGEX ( VALUES ( 'Product'[Name] ), [Total Sales] )
```

`VALUES` gives the list of product names that are visible in the present context. `AVERAGEX` goes through it. For the row "Green tea", the measure `[Total Sales]` turns the name into a filter and gives 140. Then come 130 and 280. The average is 550 / 3 = 183.3.

If you write `SUMX ( Sales, Sales[Quantity] * Sales[Price] )` in place of the measure, there is no `CALCULATE`, so there is no transition. Each product would get the full 550, and so would the average.

### When transition counts double

Transition filters by **all columns** of the current row. If two rows are equal in all columns, the filter finds both. A formula such as `SUMX ( Sales, [Total Sales] )` over two equal rows of 50 gives 100 for each of them, 200 in total. It is also slow, because the measure runs once per sale. So use measures inside iterators over short lists of unique values, such as `VALUES` of a dimension column. For the fact table itself, use plain columns.

### Correct totals

Each store gets a bonus on its sales above 200. North has 340 and South 210.

```dax
Bonus Base Wrong = MAX ( 0, [Total Sales] - 200 )

Bonus Base =
SUMX ( VALUES ( Sales[Store] ), MAX ( 0, [Total Sales] - 200 ) )
```

| Store | Bonus Base Wrong | Bonus Base |
|---|---|---|
| North | 140 | 140 |
| South | 10 | 10 |
| Total | 350 | 150 |

In the total line, the first formula subtracts 200 once from 550. The second goes through the stores and adds up the results. In one row, the list has only one store, so nothing changes there. Remember this pattern: **iterate over the level at which the rule applies**.

### Values that do not add up over time

Stock is a level and not a flow. If you have 100 pieces on Monday and 100 on Tuesday, you do not have 200. Add it up over products, but take the last day over time:

```dax
Stock at End =
VAR LastDay = MAX ( Stock[Date] )
RETURN
    CALCULATE ( SUM ( Stock[Quantity] ), 'Date'[Date] = LastDay )
```

Such numbers are called **semi-additive**. Bank balances and the number of employees are of the same kind. Think about the case that one product has no row for the last day. Here it counts as zero, and that may be wrong for your data.

### New customers

A customer is new in the period in which they bought for the first time. For this, the formula must look outside the selected dates:

```dax
New Customers =
VAR FirstDay = MIN ( 'Date'[Date] )
VAR LastDay = MAX ( 'Date'[Date] )
RETURN
    COUNTROWS (
        FILTER (
            VALUES ( Sales[Customer] ),
            VAR FirstBuy =
                CALCULATE ( MIN ( Sales[Date] ), REMOVEFILTERS ( 'Date' ) )
            RETURN
                FirstBuy >= FirstDay && FirstBuy <= LastDay
        )
    )
```

`FILTER` goes through the customers of the period. The `CALCULATE` inside does two things: it turns the current customer into a filter, and it removes the date filter, so that it finds the first purchase of all times. Then the date is compared with the period.

### How to find an error

1. Put the measure in a simple table with the dimension on which it fails.
2. Return the variables one after another in place of the result, and look at each.
3. Check a single number by hand or with a query on the source.
4. Look at the filters: which come from the visual, slicer, page and relationship?
5. Use the query view to run a query without any visual:

```dax
EVALUATE
SUMMARIZECOLUMNS (
    'Product'[Category],
    "Sales", [Total Sales],
    "Per Product", [Average per Product]
)
```

`EVALUATE` returns a table. `SUMMARIZECOLUMNS` groups by the given columns and adds the measures. This is also the form in which visuals ask the engine.

### Many similar measures

With Sales, Cost and Margin, each as current, last year, growth and year to date, you soon have a dozen formulas. A **calculation group** holds the time logic once and applies it to any measure. Use it when the same pattern repeats over many measures. For three measures it is too much.

### Exercise

Write a measure that shows the sales of the **best month** in the selected period, for example 160 for the year 2026. Use a column `'Date'[Year Month]` with values such as 2026-03.

### Solution

```dax
Best Month =
MAXX ( VALUES ( 'Date'[Year Month] ), [Total Sales] )
```

`VALUES` lists the months of the selected period. For each, the measure becomes a filter on this month through context transition. `MAXX` keeps the largest value. For 2025 it is 130 and for all years 160. With `'Date'[Month]`, March of both years would be one row, and the result for all years would be 290.

### Key points

- `CALCULATE` inside a row context turns the current row into filters, and every measure has a hidden `CALCULATE`.
- Use measures in iterators over short lists of unique values, and not over the fact table.
- For right totals, iterate over the level at which the rule applies.
- Stock and balances add up over products but not over time.

### Questions

Question: What is context transition?
Answer: It is the step in which `CALCULATE` turns the current row of a row context into filters. Since each measure is wrapped in `CALCULATE`, using a measure inside an iterator triggers it. This is why an average over products can evaluate sales for each product.

Question: Why does the total of a measure with a cap per store differ from the sum of the stores?
Answer: In the total there is no filter on the store, so the cap is applied once to the whole sum. I iterate over the stores with `SUMX ( VALUES ( ... ) )`, apply the rule for each, and add up the results.

Question: What is a semi-additive measure?
Answer: One that can be added over some dimensions but not over time, such as stock or an account balance. For a period, I take the value of the last day with data and add it only over products or accounts.

Question: How do you debug a complicated measure?
Answer: I put it in a small table, split it into variables, and return them one by one. I check one cell by hand against the source, and look at which filters reach it. A query with `EVALUATE` shows the result without the influence of a visual.

## Dashboards people can use
A dashboard with correct numbers can still fail, because nobody finds the answer on it. Good pages follow the way in which people ask: first the overall picture, then where the problem is, then the detail.

### Plan before you draw

Talk to two or three users and write down:

- Who opens the page, how often, and on which device?
- Which decision follows from it?
- Which three questions must it answer in ten seconds?

Then draw boxes on paper. One hour here saves days, because people react to a sketch more freely than to a finished page.

### A layout that works

```text
+----------------------------------------------------+
| Title with the message         Filters: year, area |
+------------+------------+------------+-------------+
| Sales      | Margin     | Orders     | Returns     |
| 1.2M  +8%  | 24%  -1 pt | 8,120 +3%  | 2.1% +0.4 pt|
+------------+------------+------------+-------------+
| Sales by month, with last year   | Change by       |
|                                  | product group   |
+----------------------------------+-----------------+
| Table: the 20 orders that need attention           |
+----------------------------------------------------+
Data of 24 March 2026, 06:00       Source: shop database
```

The most important thing is at the top left, because people begin to read there (in languages that run from left to right). Key figures always have a comparison. The page ends with the list on which someone can act. Everything is aligned to a grid, and there is free space between groups.

About five to eight visuals are enough for a page. More of them compete, and each one costs a query.

### Interaction in both tools

| Need | Power BI | Tableau |
|---|---|---|
| Choose a period or region | slicer, filter pane | filter shown on the page |
| Click a bar and filter the others | cross-filtering, set per pair of visuals | filter action |
| From year to month to day | drill down in a hierarchy | hierarchy with plus sign |
| Go to a detail page | drillthrough with a right click | action that opens a sheet |
| Details when hovering | report page tooltip | viz in tooltip |
| Show or hide a part | bookmarks and buttons | container with a show button |
| Choose the measure | field parameter | parameter |

In Power BI, a click on a bar can **filter** other visuals or only **highlight** their part. Test every pair, since a highlighted card may show something that nobody expects. Say on the page what can be clicked. Hidden functions stay unused.

**Drillthrough** is the best way to keep the first page simple. The page shows 20 product groups, and a right click leads to a page with everything about one group.

### Too many filters

Twelve slicers look flexible and mean that nobody knows what is being shown. Keep the two or three that people really use, set sensible starting values, and offer a button that resets everything. Show active filters in the title, for example "Sales, South, 2026".

### Look

Use one font, two or three text sizes and few colors. Define a **theme** in Power BI, or a template in Tableau, so all reports look related. Colors have fixed meanings: if blue is "this year", it is "this year" on each page. Leave out frames, shadows and background pictures.

### Readable for everyone

- Check the contrast of text, also of light gray notes.
- Do not show good and bad only by color.
- Give each visual a title and an alternative text for screen readers.
- Set the tab order, so people without a mouse get through the page in a sensible way.
- Avoid text smaller than about 12 points.

### Phones and big screens

A page for a wide screen is unreadable on a phone. Both tools allow a second layout for phones, with the visuals below each other. Take only the key figures and one chart. A page on a wall screen has no mouse, so nothing important may hide behind a click.

### Test with people

Give a user a real question and stay silent: "Which region has lost the most this month?" Watch where they look and click. Two or three such tests find most problems. After a month, look at the usage numbers that both platforms keep. If a page is never opened, ask why, and remove it if nobody misses it.

### Exercise

A page has a title "Dashboard", nine pie charts by region, five slicers and a table with 4,000 rows. The user is a regional manager who wants to know each Monday if their region is on target and which stores need help. What do you change?

### Solution

- Title: "South is 4 percent below target this week", built with a measure.
- At the top three figures: sales against target, margin, returns, each with the change from last week.
- In place of the nine pies, one sorted bar chart: difference from target by store. Stores below target are colored and marked with a sign.
- One line chart with sales and target over the last 13 weeks.
- One slicer for the week. The region comes from the user's rights and needs no slicer.
- The table is moved to a drillthrough page for one store.

The manager sees the answer without a click, and the reason with one.

### Key points

- Start from the decision and the three main questions of the user.
- Overview at the top, then comparison, then details that can be acted on.
- Use drillthrough or actions for details, and few filters with good starting values.
- Watch a user answer a real question before you call the page finished.

### Questions

Question: How do you begin when someone asks for a dashboard?
Answer: I ask who will use it, for which decision and how often, and write down the main questions. Then I agree on the definitions of the numbers and show a sketch. Only after that do I look at data and build a first version for a test with users.

Question: What is the difference between drill down and drillthrough in Power BI?
Answer: Drill down goes deeper within the same visual along a hierarchy, such as year, quarter, month. Drillthrough opens another page that is filtered to the selected item, for example everything about one customer.

Question: How do you make a report accessible?
Answer: Enough contrast, no meaning by color alone, titles and alternative texts for visuals, a sensible tab order and readable text sizes. I test it with the keyboard and in a view that imitates color blindness.

Question: A dashboard has 25 visuals and users say it is confusing and slow. What do you do?
Answer: Both complaints have the same cause. I ask which questions are really asked, keep the visuals that answer them, and move the rest to detail pages or remove them. Fewer visuals mean fewer queries, so it also gets faster.

## Making slow reports fast
"The report takes 20 seconds" can have four causes: the model, the formula, the page, or the source. If you change things without measuring, you lose a day. So measure first.

### Measure

In Power BI Desktop, open the **Performance analyzer**, start the recording and refresh the visuals. For each visual you see three times:

| Part | Meaning | If it is large |
|---|---|---|
| DAX query | the engine calculates | look at the measure and the model |
| Visual display | drawing on the screen | fewer points, a simpler visual |
| Other | waiting for other visuals | fewer visuals on the page |

With DirectQuery, there is also the time of the source. You can copy the query and run it in the query view or in a tool such as DAX Studio, which shows how the time is split between two parts of the engine. The **storage engine** reads and adds columns very fast and with many threads. The **formula engine** does the complicated rest, one step after another. Good formulas give most of the work to the first.

In Tableau, use **performance recording**. It shows the time for queries, layout and drawing, and the query text.

### Make the model small

Power BI keeps each column separately and compresses it with a dictionary: each different value is stored once. So the size of a column depends mostly on its number of **different values**, called its cardinality. The best measures:

- **Remove columns** that no visual or relationship uses. Long ids and comments cost most.
- **Split date and time.** One column with seconds has up to 86,400 values per day.

```python
days = 365
seconds_a_day = 24 * 60 * 60

together = days * seconds_a_day
apart = days + seconds_a_day
print("one column, up to:", f"{together:,}")
print("two columns, up to:", f"{apart:,}")
```

Output:
```text
one column, up to: 31,536,000
two columns, up to: 86,765
```

- **Round** numbers that have more decimals than anyone needs.
- **Turn off** the automatic date tables.
- **Prefer measures** to calculated columns, or make the column in the source.
- **Fewer rows**: old years as sums per month, if nobody needs their details.

### Formulas

| Slow | Better |
|---|---|
| `FILTER ( Sales, ... )` inside `CALCULATE` | a condition on one column |
| the same measure three times in a formula | a variable |
| a measure inside an iterator over the fact table | columns, or `VALUES` of a dimension |
| `IF ( ISBLANK ( x ), 0, x )` everywhere | leave it blank |
| relationships in both directions | one direction |

The fourth line is surprising. A blank lets the engine skip combinations without data. With a 0, a table of 10,000 customers and 500 products has five million rows to calculate.

### The page

Each visual sends its own query. Fewer visuals, fewer slicers with thousands of entries, and tables that start filtered help at once. Reduce what happens per click: slicers can have an Apply button, so five choices lead to one query and not to five.

### Tableau

- Use an **extract** when the source is slow. Hide unused fields before you create it, and let it be aggregated if you do not need single rows.
- **Fewer marks**. A scatter plot with 500,000 points is slow and cannot be read.
- A quick filter with "Only relevant values" asks the source again after each change. Use it rarely.
- `COUNTD` and comparisons of long texts are expensive. Whole numbers and true/false fields are cheap.
- Filters with a list of thousands of values are slower than a range or a condition.
- Too many context filters and nested LODs add queries.

### The source

With DirectQuery or a live connection, you are only as fast as the database. It needs suitable indexes or partitions, tables that are summed up in advance, and statistics that are up to date. Offer it a star schema too. A view with twelve joins behind each visual cannot be saved by any formula.

### A way to work

1. Write down the time of the slowest visual, and what is acceptable.
2. Find the part: query, drawing, source or waiting.
3. Change **one** thing.
4. Measure again, a few times, because the second run uses a cache.
5. Write down what helped.

### Exercise

A visual with one line per customer (40,000) shows Sales, Sales last year and a text such as "ok" or "check", which is never empty. It takes 15 seconds. What do you look at, and what do you change?

### Solution

The text measure returns a value for every customer, also for those without sales, so all 40,000 lines are calculated and drawn. Return a blank when there are no sales. Then ask who reads 40,000 lines. A list of the 50 customers with the largest loss is more useful and needs a Top N filter. If the measure calls `[Total Sales]` several times, put it in a variable. Measure after each step, because probably the first two already solve it.

### Key points

- Measure first: the query, the drawing, the source, or waiting for other visuals.
- Model size depends mostly on columns with many different values, so remove or split them.
- Leave empty results blank, use variables, and filter on columns.
- Fewer visuals and fewer marks help in both tools.

### Questions

Question: A Power BI report is slow. How do you proceed?
Answer: I use the Performance analyzer to see which visual takes the time and whether it is the query, the drawing or waiting. For a slow query, I check the measure and the model: size, relationships, filters on whole tables. For the rest, I reduce visuals and points. I change one thing at a time and measure again.

Question: Why does the number of different values matter for the size of a model?
Answer: Data is stored by column with a dictionary of the different values, and long runs of equal values are packed together. A column with few values compresses very well. Columns such as exact times or ids have nearly as many values as rows and compress badly.

Question: Why can replacing blanks with zero make a visual slow?
Answer: Normally, combinations without data return a blank and are skipped. With a zero, every combination of the dimensions has a value, so the engine must calculate and draw all of them.

Question: How do you speed up a Tableau dashboard on a live connection?
Answer: I record the performance to see whether queries or drawing cost the time. For slow queries, I try an extract with only the needed fields and rows, or prepared tables in the database. I also reduce the marks, the sheets on the page and filters that show only relevant values.

## Publishing, security and life with many reports
A report on your computer helps you. Published, it helps a company, and then new questions come up: who may see it, who may change it, and who repairs it?

### Where things live

| Purpose | Power BI | Tableau |
|---|---|---|
| Place where a team builds | workspace | project on the site |
| Shared data and definitions | semantic model | published data source |
| Package for many readers | app | project with view rights |
| Files | `.pbix`, `.pbip` | `.twb`, `.twbx` with data, `.hyper` for extracts |

In Power BI, you publish from Desktop to a **workspace**. Its members have a role: Viewer can only look, Contributor can build, Member can also share, and Admin can do everything. Readers normally do not get into the workspace. They get an **app**, which is a published package of its reports. So you can work in the workspace while the readers still see the last version of the app.

> Both products have a way to publish a report openly on the internet. Anyone can then see the data, also what is behind the charts. Never use it for company data, not even "for a minute".

### Access to reports and access to rows

Permission for a report says who can open it. Often this is not enough. The manager of the north may see only the north. **Row level security**, short RLS, filters the data by user.

In Power BI you define a **role** with a filter in DAX. There are two styles:

```dax
-- Static role "North", on the table Store
[Region] = "North"

-- Dynamic role, on the table UserRegion
[Email] = USERPRINCIPALNAME ()
```

With the static style, you need one role per region. The dynamic one needs a table with pairs of user and region, connected so that its filter reaches Store and from there Sales. `USERPRINCIPALNAME` gives the sign-in name of the reader. A new manager is then a new row and not a new role.

Three facts that people learn too late:

- You must add people or groups to the role in the service. Once a model has roles, a reader who is in none of them sees errors or empty visuals.
- RLS applies to **Viewers**. People with the right to edit in the workspace see everything.
- A hidden page or a hidden column is not security. Someone who may build on the model can still ask for it. Use RLS, or object level security for columns and tables.

Test with "View as" for several users, including one with no rows and one with two regions.

In Tableau, the same is done with a filter on the data source: `[Email] = USERNAME()` with a table of rights, or `ISMEMBEROF("North")` for groups. Put the filter into the published data source, so that no workbook can leave it out, and do not give readers the right to download the full data.

### From development to production

Do not change the report that 300 people use at 9 in the morning. Use separate places for development, test and production. **Deployment pipelines** in Power BI move content from one to the next and can change the connection on the way. If you save as a project (`.pbip`), the model and the report become text files, which fit into Git. Then changes can be reviewed as with other code. In Tableau, `.twb` files are XML text too, and scripts can publish them.

### One truth, many reports

If each report has its own model, "sales" has twelve definitions. Better: a few shared models, built with care, and many thin reports on top of them. Mark the trusted ones. Both tools have a sign for it, called **certified**, and only some people may give it. Write a description for each measure: what is included, returns or not, tax or not. Agree on these words with the departments, because the hardest part of BI is not the formula.

### Running it

- Schedule refreshes and send failures to a team address.
- Add tests: after the refresh, compare the sum of yesterday with the source.
- Look at the usage each quarter and retire what nobody opens.
- Before you change a model, look at the **lineage**, which shows the reports that depend on it.
- Use alerts for people who only need to know when something crosses a limit.

### Exercise

A company has 40 stores. Store managers see their store, area managers see 5 to 8 stores, and the finance team sees everything. People change often. Design the security.

### Solution

Create a table `UserStore` with the columns email and store key, one row per allowed pair. An area manager has several rows. It is filled each night from the staff system, so nobody maintains it by hand. A dynamic role filters it by `USERPRINCIPALNAME()`, and the filter passes to Store and on to Sales. Finance gets a second role without any filter. All readers use the app with view rights only. Test with one person of each kind, with a new person without rows, and with someone who left. The right of the person who left must disappear with the nightly load.

### Key points

- Readers get an app or a project with view rights, and only builders get into the workspace.
- Row level security filters rows by the signed-in user, and it does not apply to people who can edit the workspace.
- Hiding a page or column protects nothing.
- Use shared, certified models with described measures, and separate development from production.

### Questions

Question: How does dynamic row level security work?
Answer: A table lists which user may see which region or store. A role filters this table by the name of the signed-in user, and relationships carry the filter to the facts. New people only need a new row, and one role serves everyone.

Question: You set up RLS, but a colleague still sees all rows. Why?
Answer: Probably the colleague has an editing role in the workspace, such as Contributor or Member, and RLS applies only to viewers. It could also be that they are in a second role with wider rights, because the rights of several roles add up. I test with "View as" and check the memberships.

Question: Is it enough to hide the salary column from readers?
Answer: No. Hiding only cleans up the field list. Someone with the right to build on the model can still use the column in their own report or query. I remove it from the model, or use object level security.

Question: How do you bring a changed report safely to production?
Answer: I change it in a development workspace, test it with test data and user views, and let a colleague review it. Then a deployment pipeline or script moves it to test and production. The lineage shows me which other reports use the model, and I keep the last version to go back.

## Full project: a sales and returns report
You now build one report from the first talk to the published page. The shop sells online and in stores. The head of sales says: "We sell more every month, but I think returns eat it up."

### Step 1: Questions and definitions

After a short interview you have three questions: Are net sales growing? Which products have a high return rate? Is it worse online or in the stores? The user looks at it every Monday.

Agree on words, and write them down:

- **Gross sales**: quantity times price of all orders, without tax.
- **Returns**: value of returned pieces, on the day of the **return**.
- **Net sales**: gross sales minus returns.
- **Return rate**: returned value divided by gross sales.

The second point is a real decision. If a March order comes back in April, does it lower March or April? Finance usually wants April. For the quality of a product, the order month would be better. You choose one and say so on the page.

### Step 2: Data and model

The two events have different grains, so there are two fact tables with shared dimensions: Date, Product and Channel. Test the idea with a few rows in SQL first:

```sql
CREATE TABLE product (id INT PRIMARY KEY, name TEXT);
CREATE TABLE sales (day TEXT, product_id INT, channel TEXT, amount INT);
CREATE TABLE returns (day TEXT, product_id INT, channel TEXT, amount INT);
INSERT INTO product VALUES (1, 'Lamp'), (2, 'Chair'), (3, 'Vase');
INSERT INTO sales VALUES
  ('2026-02-03', 1, 'Online', 400), ('2026-02-20', 2, 'Store', 600),
  ('2026-03-05', 1, 'Online', 500), ('2026-03-09', 2, 'Online', 300),
  ('2026-03-21', 3, 'Store', 200);
INSERT INTO returns VALUES
  ('2026-03-02', 1, 'Online', 100), ('2026-03-28', 1, 'Online', 80),
  ('2026-03-15', 2, 'Store', 60);

WITH s AS (SELECT product_id, SUM(amount) AS gross
           FROM sales GROUP BY product_id),
     r AS (SELECT product_id, SUM(amount) AS returned
           FROM returns GROUP BY product_id)
SELECT p.name, s.gross, COALESCE(r.returned, 0) AS returned,
       ROUND(100.0 * COALESCE(r.returned, 0) / s.gross, 1) AS rate
FROM product p
JOIN s ON s.product_id = p.id
LEFT JOIN r ON r.product_id = p.id
ORDER BY rate DESC;
```

Output:
```text
name | gross | returned | rate
Lamp | 900 | 180 | 20.0
Chair | 900 | 60 | 6.7
Vase | 200 | 0 | 0.0
```

Each fact is summed **before** the join, so nothing is counted twice. These numbers are your test values. The finished report must show the same for these rows.

In Power Query, load both tables, set the types, keep only the needed columns, and filter the last three years early. Build Product and Channel as dimensions and one marked Date table. Each dimension gets a relationship to both facts, in one direction.

### Step 3: Measures

```dax
Gross Sales = SUM ( Sales[Amount] )

Returned = SUM ( Returns[Amount] )

Net Sales = [Gross Sales] - [Returned]

Return Rate = DIVIDE ( [Returned], [Gross Sales] )

Net Sales LY =
CALCULATE ( [Net Sales], SAMEPERIODLASTYEAR ( 'Date'[Date] ) )
```

Check them in a plain table against the test values. For March 2026: gross 1,000, returned 240, net 760, and a rate of 24 percent. For all rows, the rate is 240 / 2,000 = 12 percent, and this is not the average of the three product rates.

In Tableau, relate the two tables to the shared dimensions, or prepare both events in one table with a column "kind" (sale or return). The second way is simple too: `SUM(IF [Kind] = "return" THEN [Amount] END) / SUM(IF [Kind] = "sale" THEN [Amount] END)`.

### Step 4: The page

1. Title by a measure, such as "Net sales are 6 percent above last year, returns at 12 percent".
2. Three key figures with last year: net sales, returned value, return rate.
3. A line chart: net sales per month, with last year in gray.
4. A sorted bar chart: returned value by product, with the rate as a label. Sorting by the rate would put a product with two sales at the top.
5. A small chart: return rate by channel and month.
6. A drillthrough page for one product, with the single returns and their reasons.

At the bottom stand the time of the refresh and the sentence "Returns are counted in the month of the return".

### Step 5: Check and publish

- Compare the totals with the finance system for one closed month.
- Test an empty selection, a product without returns, and the running month.
- Measure the time of the slowest visual.
- Set up roles if channels may not see each other, and test them.
- Publish to a test workspace, let the head of sales use it for a week, and then release the app.
- Schedule the refresh after the nightly load, and send failures to the team.

After one month, ask what decision was made with it. If the answer is "we changed the photo of the lamp, because the color looked different", the project was a success.

### Exercise

The head of sales asks for the return rate by the month of the **order**, to judge the quality of products. What changes in the data and the measures?

### Solution

A return must know its order. Add the order date to the returns table and create a second, inactive relationship from it to the Date table. Then a new measure uses it:

```dax
Returned by Order Month =
CALCULATE (
    [Returned],
    USERELATIONSHIP ( Returns[Order Date], 'Date'[Date] )
)
```

The new rate divides this by gross sales. There is a trap: the last month always looks good, since its returns have not arrived yet. If returns are allowed for 30 days, show only months that ended more than 30 days ago, or mark the later ones as incomplete.

### Key points

- Agree on definitions first, above all which date counts.
- Two events mean two fact tables with shared dimensions, summed before they are compared.
- Keep a few hand-checked test values and compare the report with them.
- Sort by value and not by a rate that rests on few cases.
- A project ends with a decision and not with the publication.

### Questions

Question: How do you make sure that the numbers in a new report are right?
Answer: I agree on definitions in writing, calculate a few cases by hand or in SQL, and compare them with the measures. Then I check totals for a closed period against a trusted system such as finance. I also test the edges: empty selections, returns without a sale in the period, and the current month.

Question: Why are sales and returns two fact tables?
Answer: They are different events with their own dates and their own number of rows. In a join, a sale with two returns would appear twice. As two facts with shared dimensions, each keeps its grain and both can be filtered by product, date and channel.

Question: Why should you be careful with a ranking by return rate?
Answer: With few sales, one return gives a very high rate by chance. I sort by the returned value, or show the rate only above a minimum number of sales, and display that number next to it.
