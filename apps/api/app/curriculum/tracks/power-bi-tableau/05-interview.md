---
title: Interview preparation
level: advanced
---

## How BI interviews work, and the tricky questions
Interviews for data analysts and BI developers usually have three parts: questions about terms, a practical task with SQL or one of the tools, and a talk about a project of yours. This lesson goes through what is asked and where good candidates slip.

### What each part tests

| Part | Typical question | What a strong answer shows |
|---|---|---|
| Terms | "Row context or filter context?" | one exact sentence and a small example |
| Model | "How would you model orders and budgets?" | grain, star schema, shared dimensions |
| Formulas | "Write sales of last year" | the pattern, and what could go wrong |
| Design | "Improve this dashboard" | users and decisions before colors |
| Project | "Tell me about a report you built" | what changed because of it |

If you know only one of the two tools, say so and show that you know the idea behind it: "I have not used `FIXED`, but it is a grouped subquery that is joined back. In DAX I would use `CALCULATE` or an iterator for it." This is a good answer.

### The same idea in both tools

| Idea | Power BI | Tableau |
|---|---|---|
| Stored copy | Import | Extract |
| Direct query | DirectQuery | Live |
| Shared definitions | semantic model | published data source |
| Value at a fixed level | `CALCULATE` with `REMOVEFILTERS` or `ALLEXCEPT` | `FIXED` |
| Average of a finer level | `AVERAGEX ( VALUES ( ... ) )` | `INCLUDE` |
| Running total | `CALCULATE` with dates up to the last one | `RUNNING_SUM` |
| Chosen value | numeric or field parameter | parameter |
| User filter | RLS role with `USERPRINCIPALNAME` | user filter with `USERNAME` |
| Data preparation | Power Query | Tableau Prep |

### Tricky questions about DAX

**"What does this return in a table by category?"** The measure is `CALCULATE ( [Total Sales], 'Product'[Category] = "Tea" )`. It is the sales of Tea in every row, since the filter replaces the one from the row. In a table by **store**, it is the Tea sales of each store, because there the row filters another column.

**"And in a table by product name?"** Green tea and Black tea show their own sales, and Espresso shows a blank. The filter on the name from the row stays, and the filter on the category is added.

**"What is the difference between `ALL` and `VALUES`?"** `VALUES` returns the values that are visible in the present context. `ALL` returns all values and ignores the filters. Inside `CALCULATE` as a filter, `ALL` simply removes filters.

**"`COUNT`, `COUNTROWS`, `DISTINCTCOUNT`?"** `COUNT` counts rows in which the column is not blank, `COUNTROWS` counts the rows of a table, and `DISTINCTCOUNT` counts different values, and a blank is one of them. Distinct counts do not add up: a customer who buys in two months is one customer in the year.

**"Why does a slicer show an entry called (Blank)?"** The fact table has a key that is missing in the dimension. Power BI adds one empty row to the dimension for such facts, so that totals stay right. The repair is in the data: add the missing product, or an entry "Unknown".

### Tricky questions about Tableau

**"Joins, relationships, blending?"** A join makes one flat table, and rows can multiply. A relationship keeps each table at its grain and decides per view what is needed. Blending queries two sources separately and combines the results on common dimensions, with one of them as the leading source.

**"Why does an asterisk stand in the cell?"** The field is used as an attribute, `ATTR`, and there is more than one value in the group.

**"Context filter?"** An ordinary filter that is moved forward in the order of operations, so that Top N filters and `FIXED` see only the rows it lets through.

### The practical task

Often you get a file and one hour. Use this order:

1. Look at the data for five minutes: grain, types, empty and double rows. Say aloud what you notice.
2. Ask what question the page should answer. If nobody answers, choose one and write it down.
3. Build a small star: even one file can be split into facts and dimensions.
4. Write three or four measures, and check one number by hand.
5. Make one clean page with a title that states a result.
6. Name what you would do with more time.

Candidates who begin with colors usually run out of time before the numbers are right.

### Talking about your project

Prepare one report that you know completely. Tell who used it, what the hard part was in the data, one decision about the model, one mistake that you found, and what happened because of the report. Be ready for "How do you know that the numbers were right?".

### Exercise

Explain filter context to a person from sales, in under a minute and without any formula.

### Solution

"Think of our order list as a pile of paper. The number 'total sales' is a rule: add up the amounts on the papers in your hand. If a cell in the table stands for the south in March, the tool first takes only the papers from the south and from March, and then uses the rule. If you click on a product, the pile gets smaller again. So the rule never changes, only the pile does. The total at the bottom uses all papers of your selection, and that is why an average there is not the average of the lines above."

A good explanation uses something the listener knows, and ends with a case that has confused them before.

### Key points

- Give one exact sentence, a small example, and the usual mistake.
- If you know only one tool, explain the idea and how that tool solves it.
- A filter in `CALCULATE` replaces a filter on the same column and adds to those on others.
- In a practical task, check the data and one number by hand before you design.

### Questions

Question: What is the difference between ALL and ALLSELECTED?
Answer: Both ignore the grouping of the visual. `ALL` also ignores slicers and other filters on these columns, so it gives the total of everything. `ALLSELECTED` keeps the filters that come from outside the visual, so it gives the total of what the user has selected.

Question: Why is the number of customers in the year smaller than the sum of the months?
Answer: It is a distinct count. A customer who buys in January and in March counts in both months but only once in the year. The total is calculated again over the whole year, and this is correct.

Question: A slicer for products shows a blank entry. Where does it come from?
Answer: The fact table has product keys that do not exist in the product table. The model groups these facts under an empty row, so the total stays complete. I look for the missing keys and correct the load, for example with an entry for unknown products.

Question: Which would you choose, Power BI or Tableau?
Answer: It depends on what is there. Power BI fits well where the company already uses Microsoft tools and wants strong shared models with DAX. Tableau is strong in free visual exploration and runs on Mac as well. I would compare the skills in the team, the data sources, the way of sharing, and the total cost, and test both on one real report.

## BI scenarios with full answers
In these cases the first idea is often the wrong one. Give your own answer aloud before you read the solution. A good answer says what you check first, why, and how you would know that it is solved.

### A pattern for "the number is wrong"

This is the most common scenario, so learn an order for it:

1. **Which number, where, and compared with what?** Get the exact cell, the filters, and the other figure.
2. **Definition.** With tax or without? Order date or delivery date? Are returns included?
3. **Freshness.** When was each of the two last refreshed?
4. **Filters.** Slicers, page filters, rights of the user, hidden filters on a visual.
5. **Model.** Double rows after a merge, missing keys, a relationship that is inactive or filters both ways.
6. **Formula.** Average of ratios, a total that is calculated again, a filter that replaces another.

Most cases end at step 2 or 3, and only a few at step 6. If you begin with the formula, you may "repair" a number that was right.

### The pattern on one case

The case: "Your report shows 9.6 million for March, and finance has 9.1. Finance is right, they say."

I first ask for both figures with their filters, and for the report from which finance takes its number. The difference is about 5 percent, which is often a sign of one group that is missing or included. I ask about the definition: finance may leave out orders that were paid but not yet sent. Then I compare per day and per region. If the difference is spread evenly, it is a definition. If it sits on one day or in one store, it is data. Say that all of it falls on March 31. Then the next suspect is the **time zone**: the shop database stores times in UTC, and finance uses local time, so some orders belong to another day. We agree on local time, I change the load at one place, compare again for two closed months, and write the rule into the description of the measure.

The end is important. A repaired number without a written rule comes back in the next quarter.

### Exercise

**Everything doubled.** After a change in Power Query yesterday, all sales are about 30 percent too high, but only for some products. What happened, and how do you prove it?

### Solution

Different factors for different products point to a merge with a key that is not unique. Someone probably added a column from a table that has several rows for some products, such as one per supplier or per price period. Each sale of these products now appears once per match.

Proof: count the rows of the sales table before and after the merge step. They must be equal. Then group the other table by product and look for a count above 1. The repair is to make this table unique first, for example by taking only the current price, or to load it as its own table with its own grain. To prevent it, add a check after each refresh that compares the number of rows and the sum of sales with the source.

### Exercise

**Forty requests.** You are the only BI person. Forty requests are waiting, and each department says that its own is urgent. What do you do?

### Solution

First I make the list visible in one place, with the question behind each request, and not only "a dashboard for X". Many will turn out to be the same need. Then I ask for each: which decision depends on it, how often, and what happens without it? With two or three heads of department, we put them in order once every two weeks, so the order is not my private choice.

At the same time I reduce the stream. A well-built shared model for sales with good descriptions lets skilled people in the departments build their own simple pages. I offer one open hour per week for their questions. I also look at old reports, since those that nobody opens cost time at each change. The sign of success is that the time from a request to an answer falls, and not the number of dashboards.

### Exercise

**The live wish.** The board wants a wall screen with sales "in real time". The data is in the shop database that also serves the web shop. What do you propose?

### Solution

I ask what someone would do differently at 10:05 than at 11:00. If nobody can say, an hourly refresh with the time on the screen is enough, and it is cheap.

If there is a real need, for example during a big sale, I would not send queries from a report to the shop database every few seconds. That can slow the shop at the worst moment. Better is a copy of the database for reading, or a small table that is filled with sums per minute, and a page with two or three simple figures that asks this table directly. I would also show the usual value for this time of the day next to the current one. Without it, "4,200 orders" says nothing.

### Exercise

**The uncomfortable chart.** Your boss asks you to begin the axis of a bar chart at 90 percent, "so that customers see the improvement better". The change is from 94 to 95 percent. How do you react?

### Solution

I say what readers would see: the second bar looks a quarter longer, while the real change is one point. If a customer notices it, they will doubt all our figures.

Then I offer a way to tell the true success. If the topic is errors, 94 to 95 percent correct means that errors fell from 6 to 5 percent, which is one sixth less, and this is honest and strong. A line chart over twelve months with a labeled axis can show a steady rise without exaggeration. Or a simple sentence with both numbers does the job. If my boss still insists on the cut bars, I ask for a clear mark on the axis at least, and say openly that I advise against it.

### Key points

- For a wrong number, check definition, freshness and filters before the model and the formula.
- Different factors for different items point to a join or merge with a key that is not unique.
- Ask what decision follows from a request before you build anything or make it live.
- Honest charts protect the trust in all your other numbers.
- Write the agreed rule down, or the same question returns.

### Questions

Question: Two departments use different definitions of "active customer". What do you do?
Answer: I write down both with the number each gives, and ask what each is used for. If both make sense, they become two measures with clear names, such as "Customers with a purchase in 30 days". If only one is needed, the owner of the topic decides, and the definition goes into the shared model.

Question: The refresh failed last night, and the board meets in an hour. What do you do?
Answer: I tell the users at once that the data is from the day before, and show the time on the page. Then I read the error: password, gateway, a changed column or a time limit. If a repair within the hour is safe, I do it and check the totals. If not, the meeting works with the older data that is clearly marked.

Question: Users export your report to a spreadsheet each week. Is that a problem?
Answer: It is a sign. I ask what they do there. Perhaps a column, a comparison or a comment field is missing, and I can add it. If they need free analysis, a connection from the spreadsheet to the shared model is better than copies, because the numbers and the access rules stay in place.

Question: How would you take over 60 reports from a person who left?
Answer: I list them with their use, owner, data source and last refresh. Reports that nobody opens are archived after a notice. For the important ones, I check who owns the connection accounts, since these often belong to the person who left, and I compare the main figures with the source. Then I move them step by step to shared models.
