---
title: First reports and good charts
level: basic
---

## What the two tools do, and your first chart
A shop has three years of sales in a database. The owner asks: "Which products grow, and where do we lose money?" You could write a query for each question and copy the result into a slide. Next week the questions are different and the numbers are old. **Business intelligence** tools, short BI, solve this. They connect to data, let you define the numbers once, and give people pages with charts that they can filter themselves.

Power BI and Tableau are two widely used tools of this kind. Many jobs ask for one and accept the other, because the ideas are the same. This course teaches the ideas once and shows both.

### The parts of each tool

| Job | Power BI | Tableau |
|---|---|---|
| Build on your computer | Power BI Desktop (Windows) | Tableau Desktop (Windows, Mac) |
| Clean data | Power Query, built in | Tableau Prep, and simple steps in Desktop |
| Data and definitions | semantic model | data source |
| Calculations | DAX measures and columns | calculated fields |
| One chart | visual | worksheet |
| Page with charts | report page | dashboard |
| Share with others | Power BI service | Tableau Cloud or Tableau Server |

One word needs care. In Power BI, a **report** has pages with visuals, and a **dashboard** is a separate thing: one page in the service with tiles pinned from reports. In Tableau, a dashboard is the page on which you place your worksheets.

### From data to a chart

The way is the same in both:

1. **Connect** to a file or a database.
2. **Clean**: right types, no empty rows, clear names.
3. **Model**: say how the tables belong together.
4. **Calculate**: define numbers such as sales and margin.
5. **Show**: drag fields into a chart.
6. **Share**: publish it, set who may see it, and refresh the data.

In Power BI, you choose a visual, for example a bar chart, and drag fields into its boxes: the category to the axis and the amount to the values. In Tableau, you drag fields to the shelves **Columns** and **Rows** and to the **Marks** card, which controls color, size, label and detail. Tableau then draws a fitting chart, and you can change its type.

### Dimensions and measures

Both tools build charts from two kinds of fields.

- A **dimension** describes: city, product, month. It splits the data into groups.
- A **measure** is a number that is calculated for each group, such as the sum of sales.

If you put the city on the axis and sales on the values, the tool groups the rows by city and adds up each group. If you add the month, it calculates again for each city and month. You did not write a formula per cell. The chart asks, and the measure answers for the group. Keep this picture in mind, because the hardest part of this course is built on it.

An id is a number, but it is a dimension. The sum of order numbers has no meaning. In Power BI, set the summarization of such columns to "Don't summarize". In Tableau, move the field to the dimensions.

In Tableau, fields are also **discrete** (blue) or **continuous** (green). A discrete field makes headers, one per value. A continuous one makes an axis. The same date can be both: twelve headers for the months, or one line through time.

### The first trap: ratios

A ratio, such as profit margin, must be calculated from the totals. Do not add or average the ratios of the rows.

```python
shops = [("A", 10, 100), ("B", 90, 300)]  # name, profit, sales

ratios = [profit / sales for _, profit, sales in shops]
profit = sum(p for _, p, _ in shops)
sales = sum(s for _, _, s in shops)

print(f"average of the ratios: {sum(ratios) / len(ratios):.0%}")
print(f"ratio of the sums: {profit / sales:.0%}")
```

Output:
```text
average of the ratios: 20%
ratio of the sums: 25%
```

The company earned 100 on sales of 400, so 25 percent is right. The average of 10 and 30 percent treats a small shop like a large one. In both tools, write the ratio as one sum divided by another:

```dax
Margin = DIVIDE ( SUM ( Sales[Profit] ), SUM ( Sales[Amount] ) )
```

```text
Tableau:  SUM([Profit]) / SUM([Sales])
```

### Exercise

You have a table with the columns order id, date, city, customer id, quantity, unit price. Sort them into dimensions and measures. Which chart answers "How did sales develop in each city?", and what goes where?

### Solution

Dimensions are order id, date, city and customer id, although two of them are numbers. Quantity can be summed. The unit price must **not** be summed: the sum of prices means nothing. Sales are quantity times unit price for each row, and then the sum. The chart is a line chart with the month on the horizontal axis, sales as the value, and the city as color. With more than about five cities, small separate charts are easier to read than one with many lines.

### Key points

- The way is connect, clean, model, calculate, show and share, in both tools.
- A dimension makes groups, and a measure is calculated again for each group.
- Ids are dimensions, even if they are stored as numbers.
- Calculate a ratio from sums, never as the average of row ratios.

### Questions

Question: What is the difference between a dimension and a measure?
Answer: A dimension describes and groups the data, such as city or month. A measure is a number that is calculated for each group, such as total sales. The same measure gives different values depending on the dimensions in the chart.

Question: Why is the average of each shop's margin not the margin of the whole company?
Answer: It gives a small shop the same weight as a large one. The company's margin is total profit divided by total sales, so large shops count for more.

Question: What is the difference between a report and a dashboard in Power BI?
Answer: A report has one or more pages with interactive visuals on one semantic model. A dashboard is a single page in the service with tiles that are pinned from one or several reports. In Tableau, the word dashboard means the page with several worksheets.

Question: What does discrete or continuous mean for a date in Tableau?
Answer: A discrete date gives separate headers, such as January to December, which is good for comparing the same months of several years. A continuous date gives one axis through time, which is good for trends.

## Choosing a chart that answers the question
A chart is an answer. So start with the question and not with the menu of charts. "Show the sales" is not a question. "Which five products lost the most since last year?" is one, and it already tells you what the chart must show.

### From question to chart

| Question | Chart |
|---|---|
| Which is larger? | bar chart, sorted by size |
| How does it change over time? | line chart |
| Do two numbers move together? | scatter plot |
| How are the values spread? | histogram, box plot |
| What are the parts of a total? | stacked bar, or a pie with two or three parts |
| How far from the target? | bar with a target line |
| Where? | map, if the place itself matters |
| Exact values? | table, with little color |
| One key figure? | a card with the number and a comparison |

A number alone says nothing. "Sales: 1.2 million" needs "8 percent more than last year" or "target 1.3 million" next to it.

### How the eye compares

People judge some things exactly and others badly. **Position** and **length** are easy to compare. **Angle**, **area** and **color strength** are hard. This explains most rules:

- Bars work because we compare lengths. So the axis of a bar chart must **start at zero**. With an axis from 90 to 100, a value of 98 looks four times as large as 92.
- In a line chart, people follow the slope. A shorter axis is acceptable if it is labeled.
- A pie chart asks people to compare angles. With six slices, nobody can say which is larger.
- Bubbles and maps with colored areas show a rough picture only. A large region looks important even if nobody lives there.

### Sorting, color and words

**Sort** bars by value and not by the alphabet, unless the order has a meaning, such as months or age groups.

Use **color** to say something. Make everything gray and color the one bar that you talk about. If each bar has its own color, the reader looks for a meaning that is not there. Use the same color for the same thing on all pages. There are three kinds of scales: separate colors for categories, light to dark for an amount, and two colors with a neutral middle for values above and below a point, such as profit and loss.

About one in twelve men cannot tell some reds from some greens. Do not mark good and bad by these two colors alone. Add a sign, an arrow or a word. Blue and orange are easier to tell apart.

Write the **message in the title**. "Sales by region" describes the chart. "The south has shrunk for three months" tells the reader what to look at. For a page that is refreshed daily, use a title that stays true, or build it with a formula.

### Two charts that mislead

**Two axes** in one chart, with sales on the left and visitors on the right, seem to show that both move together. But you can choose the axes so that any two lines meet. Two charts below each other, with the same time axis, are more honest.

**3D** effects make the front parts look larger. They never add information.

### Many lines

A line chart with twelve lines is called spaghetti for a good reason. You can show **small multiples**: one small chart per category, all with the same axes. Or keep all lines in light gray and color the one that the user has selected.

### Tables are fine

If people need the exact number for one customer, a table is right. Keep it readable: numbers aligned to the right, equal decimals, thin lines, units in the header. Background colors or small bars inside the cells help people to find the extremes.

### Change in percent and in numbers

"Product X grew by 300 percent" can mean from 1 to 4 pieces. "Product Y fell by 2 percent" can mean a loss of a million. Show both the relative and the absolute change, or order by the absolute one.

### Exercise

A colleague shows sales of eight product groups for two years: two pie charts with eight slices each, next to each other. The message is "Garden has grown the most". What do you draw?

### Solution

One bar chart with the **change** for each group, from the largest growth to the largest loss. "Garden" is colored and the others are gray, and the title is the message. Next to the bars stand the sales of both years as numbers. The two pies force the reader to compare angles across two pictures. And they show only shares: if all groups grow by the same rate, the pies do not change at all.

If the audience also wants to see the levels, a **slope chart** works: two points per group, one per year, joined by a line.

### Key points

- Start with the question: bars for comparing, lines for time, scatter plots for the relation of two numbers.
- Bars start at zero, because their length is the message.
- Use color for a meaning, and never only red and green.
- Put the message in the title and a comparison next to each key figure.

### Questions

Question: Why should a bar chart start at zero when a line chart does not always have to?
Answer: Readers judge bars by their length, so a cut axis makes small differences look large. In a line chart they follow the slope, so a shorter, clearly labeled axis can be acceptable.

Question: When is a pie chart acceptable?
Answer: For the parts of one total, with two or three clearly different slices, when a rough share is enough. For more parts, or for comparing totals or years, sorted bars are easier to read exactly.

Question: What is the problem with two different axes in one chart?
Answer: The scales are chosen freely, so any two lines can be made to cross or to run together. Readers see a relation that may not exist. Two charts below each other with a common time axis, or a scatter plot, are clearer.

Question: A manager wants a dashboard "with all numbers". What do you do?
Answer: I ask which decisions are made with it and how often. Then I choose the few numbers that support them, each with a comparison, and put the details on other pages. A page with everything makes the important number hard to find.
