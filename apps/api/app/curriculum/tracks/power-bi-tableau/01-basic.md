---
title: The basics
level: basic
---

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

### Key points

- It gives a small shop the same weight as a large one.

### Questions

Question: Why is the average of each shop's margin not the margin of the whole company?
Answer: It gives a small shop the same weight as a large one. The company's margin is total profit divided by total sales, so large shops count for more.

## Choosing a chart that answers the question
Start from the question and not from the chart menu. To compare categories, use bars, sorted by size. For change over time, use a line. To see whether two numbers move together, use a scatter plot. For one key figure, show the number and what to compare it with, such as last month or the target. Bars must start at zero, because people compare their lengths, while a line may use a shorter axis if it is labeled. Pie charts are hard to read beyond a few slices. Do not use color alone to carry meaning, since some readers cannot tell red from green. Put the main message in the title and keep one screen for one purpose.

### Key points

- Readers judge bars by their length, so a cut axis makes small differences look large.

### Questions

Question: Why should a bar chart start at zero when a line chart does not always have to?
Answer: Readers judge bars by their length, so a cut axis makes small differences look large. In a line chart they follow the slope, so a shorter, clearly labeled axis can be acceptable.
