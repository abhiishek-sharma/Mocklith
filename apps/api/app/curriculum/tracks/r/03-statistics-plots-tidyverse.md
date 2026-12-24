---
title: Statistics, plots and the tidyverse
level: intermediate
---

## Describe data and choose a plot
Before you test or model anything, look at the data. Two numbers cannot describe a column, and a wrong value is easier to see in a picture than in a table. This lesson shows the numbers that describe one variable, and the plot that fits each question.

### Center and spread

```r
waits <- c(2, 3, 3, 4, 5, 6, 40)
print(mean(waits))
print(median(waits))
print(round(sd(waits), 2))
print(IQR(waits))
print(quantile(waits))
print(summary(waits))
```

Output:
```text
[1] 9
[1] 4
[1] 13.74
[1] 2.5
  0%  25%  50%  75% 100%
 2.0  3.0  4.0  5.5 40.0
   Min. 1st Qu.  Median    Mean 3rd Qu.    Max.
    2.0     3.0     4.0     9.0     5.5    40.0
```

These are waiting times in minutes. The **mean** is 9, but six of the seven people waited 6 minutes or less. One wait of 40 pulled it up. The **median**, the middle value after sorting, is 4 and describes a typical wait better. When mean and median differ a lot, the data is skewed or has an extreme value.

The **standard deviation** `sd` says how far values usually lie from the mean, and it is sensitive to the same extreme value. The **interquartile range** `IQR` is the width of the middle half and is not. R uses the sample formula for `sd` and `var`, which divides by n minus 1.

A common rule marks a value as an **outlier** when it is more than 1.5 times the IQR outside the middle half. Here the limit is 5.5 + 1.5 * 2.5 = 9.25, so 40 is marked. An outlier is a question, not an error. Find out what happened before you remove it, and report that you did.

### Two variables together

`cor(x, y)` gives the **correlation**, a number from -1 to 1 for how well a straight line describes the relation. A value near 0 does not mean "no relation", since a curve can have correlation 0. And a strong correlation does not show that one thing causes the other. For two categories, count with `table(a, b)`, and turn counts into shares per row with `prop.table(table(a, b), 1)`.

### Which plot answers which question

| Question | Plot | Base R | ggplot2 |
|---|---|---|---|
| How is one number spread? | histogram | `hist(x)` | `geom_histogram()` |
| How do groups differ? | box plot | `boxplot(y ~ g)` | `geom_boxplot()` |
| Do two numbers move together? | scatter plot | `plot(x, y)` | `geom_point()` |
| How does it change over time? | line | `plot(t, y, type = "l")` | `geom_line()` |
| How large are the categories? | bars | `barplot(table(g))` | `geom_bar()` |

- A **histogram** cuts the range into bins and draws a bar for the count in each. The number of bins changes the picture, so try several with `breaks`.
- A **box plot** draws a box around the middle half, a line at the median, and dots for possible outliers. It hides two separate peaks, so show the points as well when there are few.
- In a **scatter plot**, each point is one row. With many points, make them half transparent, or they become one dark area.
- Bars must start at zero, because the eye compares their length.

### Draw and save with base R

Base graphics work like a sheet of paper. One call opens the plot, and later calls draw on top of it. To save a plot, open a file device, draw, and close it.

```r
hours <- c(1, 2, 3, 4, 5, 6)
marks <- c(52, 55, 61, 62, 70, 72)

png("marks.png", width = 1200, height = 800, res = 150)
plot(hours, marks,
  main = "Marks rise with hours of study",
  xlab = "Hours of study", ylab = "Marks (0 to 100)", pch = 19
)
abline(lm(marks ~ hours), col = "steelblue", lwd = 2)
dev.off()
```

The file shows six filled dots that climb from the lower left to the upper right, with a blue line through them. `main` is the title, `xlab` and `ylab` name the axes, and `pch = 19` asks for filled dots. `abline` adds the fitted line. If you forget `dev.off()`, the file stays empty or damaged. In a script without a device, R writes the plots to `Rplots.pdf`.

A useful plot has a title that says the finding, axis names with units, and no decoration that carries no information. Choose colors that differ in brightness too, so that color blind readers and gray prints still work.

### Exercise

For `sizes <- c(10, 11, 11, 12, 13, 14, 30)`, print the mean, the median, and all values that the 1.5 times IQR rule marks at the upper end.

### Solution

```r
sizes <- c(10, 11, 11, 12, 13, 14, 30)
print(round(mean(sizes), 2))
print(median(sizes))
limit <- quantile(sizes, 0.75, names = FALSE) + 1.5 * IQR(sizes)
print(limit)
print(sizes[sizes > limit])
```

Output:
```text
[1] 14.43
[1] 12
[1] 17.25
[1] 30
```

The upper quartile is 13.5 and the IQR is 2.5, so the limit is 13.5 + 3.75.

### Key points

- Report the median with the mean when data is skewed.
- An outlier is a value to investigate, not one to delete by habit.
- Correlation measures a straight line relation and says nothing about cause.
- Histogram for one number, box plot for groups, scatter plot for two numbers, line for time.
- Close a plot file with `dev.off()`.

### Questions

Question: The mean of a column is much larger than its median. What does that tell you?
Answer: A few large values pull the mean up, so the data is skewed to the right or holds an extreme value. The median describes a typical case better. I would look at a histogram and check whether the large values are real.

Question: What does a box plot show, and what can it hide?
Answer: It shows the median, the middle half of the data as a box, and possible outliers as points. It hides how many values there are and whether the data has two peaks. A histogram, or points drawn over the box, shows that.

Question: Two variables have a correlation of 0. Are they unrelated?
Answer: Not always. Correlation measures only a straight line relation. A U shape can have correlation 0 and still be a strong relation, so I look at a scatter plot.

## Simulation, tests and linear models
You measured two versions of a page, and version B was faster. Is it really faster, or was it luck? Statistics gives a careful answer to such questions. R has the tools built in, and most of the work is choosing the right one and reading the result honestly.

### Distributions and simulation

For each common distribution, R has four functions that differ in the first letter.

| Letter | Meaning | Example for the normal distribution |
|---|---|---|
| `d` | height of the curve, or probability of an exact count | `dnorm(0)` |
| `p` | probability of a value up to x | `pnorm(1.96)` |
| `q` | the value below which a share lies | `qnorm(0.975)` |
| `r` | random values | `rnorm(100)` |

```r
print(round(pnorm(1.96), 3))
print(round(qnorm(0.975), 2))
print(dbinom(3, size = 10, prob = 0.5))
set.seed(42)
a <- rnorm(5)
set.seed(42)
b <- rnorm(5)
print(identical(a, b))
```

Output:
```text
[1] 0.975
[1] 1.96
[1] 0.1171875
[1] TRUE
```

`dbinom` gives the chance of exactly 3 heads in 10 fair coin throws. `set.seed` fixes the start of the random numbers, so the same script gives the same "random" values. Call it once at the top of a simulation. Simulation can answer questions that are hard to calculate: write the situation as code, repeat it 10,000 times with `replicate`, and count how often the event happens.

### A test for two groups

A test starts from the **null hypothesis**: there is no difference. The **p-value** is the probability of a difference at least as large as yours if the null hypothesis were true. A small p-value says that the data fits badly with "no difference".

```r
old <- c(12.1, 11.4, 13.0, 12.6, 11.9, 12.4)
new <- c(11.2, 10.9, 12.1, 11.5, 11.0, 11.7)
result <- t.test(old, new)
print(round(mean(old) - mean(new), 2))
print(round(result$p.value, 3))
print(round(as.numeric(result$conf.int), 2))
```

Output:
```text
[1] 0.83
[1] 0.019
[1] 0.17 1.49
```

`t.test` returns a list, and you take parts of it by name. The **confidence interval** is more useful than the p-value, because it gives a size: the data fits with an improvement between about 0.17 and 1.49. If the measurements come in pairs, such as the same machine before and after, add `paired = TRUE`.

The p-value is not the probability that the null hypothesis is true. A small one does not mean that the effect is large. And if you run 20 tests on pure noise, about one will be below 0.05, so correct for many tests with `p.adjust`.

| Data | Test |
|---|---|
| means of two groups | `t.test` |
| two groups, small and far from normal | `wilcox.test` |
| means of three or more groups | `aov`, then `TukeyHSD` |
| counts in categories | `chisq.test`, or `fisher.test` for small counts |
| shares, such as clicks per visit | `prop.test` |

### Linear models

A **linear model** describes one number by others. The formula `marks ~ hours` reads "marks explained by hours".

```r
study <- data.frame(
  hours = c(1, 2, 3, 4, 5, 6),
  marks = c(52, 55, 61, 62, 70, 72)
)
fit <- lm(marks ~ hours, data = study)
print(round(coef(fit), 2))
print(round(summary(fit)$r.squared, 3))
print(round(unname(predict(fit, data.frame(hours = 7))), 1))
print(round(unname(residuals(fit)), 2))
```

Output:
```text
(Intercept)       hours
      47.40        4.17
[1] 0.97
[1] 76.6
[1]  0.43 -0.74  1.09 -2.09  1.74 -0.43
```

The **intercept** is the predicted mark for 0 hours, and the slope says that one more hour goes with about 4.17 more marks. **R squared** is the share of the variation that the model explains. The **residuals** are the differences between real and predicted values. `summary(fit)` prints a full table with a standard error and a p-value for each coefficient.

Before you trust the model, call `plot(fit)` and look at the residuals. They should spread evenly around zero. A curve means that a straight line is wrong. A funnel means that the spread grows, so the standard errors are not reliable. Predicting far outside the data, for example for 20 hours, gives a mark above 100.

| Formula | Meaning |
|---|---|
| `y ~ a + b` | both effects |
| `y ~ a * b` | both effects and their interaction |
| `y ~ .` | all other columns |
| `y ~ a + I(a^2)` | a curve, `I` protects the arithmetic |
| `log(y) ~ a` | model the logarithm of y |

A factor in a formula becomes one column of 0 and 1 for each level except the first, which is the reference. For a yes or no result, use logistic regression: `glm(bought ~ age, family = binomial, data = visits)`. Its coefficients are on the log odds scale, and `predict(fit, type = "response")` gives probabilities.

### Exercise

Use a simulation to estimate the chance that the sum of two dice is at least 10. The exact answer is 6/36. Print whether the estimate from 100,000 throws is within 0.01 of it.

### Solution

```r
set.seed(1)
throws <- 100000
first <- sample(1:6, throws, replace = TRUE)
second <- sample(1:6, throws, replace = TRUE)
estimate <- mean(first + second >= 10)
print(abs(estimate - 6 / 36) < 0.01)
```

Output:
```text
[1] TRUE
```

The mean of a logical vector is a share, so no loop is needed. The error of such an estimate shrinks with the square root of the number of throws.

### Key points

- `d`, `p`, `q` and `r` give density, probability, quantile and random values.
- The p-value assumes that there is no effect. It is not the chance that the null hypothesis is true.
- Report an effect with its confidence interval, not only a p-value.
- In `lm`, read the coefficients, then check the residuals before you believe them.

### Questions

Question: What is a p-value, in plain words?
Answer: It is the probability of seeing a result at least as extreme as mine if there were no real effect. A small value means the data fits badly with no effect. It does not give the probability that the hypothesis is true, and it does not measure how large the effect is.

Question: What does a confidence interval add to a p-value?
Answer: It shows the range of effect sizes that fit the data, in the original unit. So I can judge whether the effect is large enough to matter and how uncertain it is. An interval that includes zero matches a result that is not significant.

Question: How do you check whether a linear model is appropriate?
Answer: I plot the residuals against the fitted values. They should scatter evenly around zero with no pattern. A curve means a missing term, a funnel means uneven variance. I also look for single points with a strong influence and think about whether the rows are independent.

Question: Why do you call set.seed before a simulation?
Answer: It fixes the start of the random number generator, so the same code gives the same numbers. Others can reproduce the result, and tests stay stable. I set it once at the start and not inside a loop, where it would repeat the same values.

## Work in the tidyverse style
The **tidyverse** is a group of packages that share one style. Many teams write all their data code with it, so you must be able to read it even if you prefer base R. The main ones are `dplyr` for tables, `tidyr` for the shape of tables, `readr` for files, `stringr` for text, `lubridate` for dates, `purrr` for lists and `ggplot2` for plots. `library(tidyverse)` loads them together.

### The pipe

A chain of steps is hard to read from the inside out. The **pipe** passes the result on its left as the first argument of the call on its right. Base R has had its own pipe, `|>`, since version 4.1.

```r
sizes <- c(8, 3, 11, 5)
print(head(sort(sizes, decreasing = TRUE), 2))
sizes |>
  sort(decreasing = TRUE) |>
  head(2) |>
  print()
```

Output:
```text
[1] 11  8
[1] 11  8
```

Read `|>` as "then". Older code uses `%>%` from the package magrittr, which works almost the same. Two differences matter: the base pipe needs the round brackets after the function name, and its placeholder for another argument is `_`, used with a name, as in `data |> lm(y ~ x, data = _)`.

### The main verbs of dplyr

| Verb | Does | Base R |
|---|---|---|
| `filter(d, total > 30)` | keep rows | `d[which(d$total > 30), ]` |
| `select(d, id, total)` | keep columns | `d[, c("id", "total")]` |
| `mutate(d, tax = total * 0.1)` | add or change columns | `d$tax <- d$total * 0.1` |
| `arrange(d, desc(total))` | sort rows | `d[order(-d$total), ]` |
| `summarise(d, sum(total))` | reduce to one row per group | `aggregate`, `tapply` |
| `left_join(d, z, by = "city")` | join tables | `merge(..., all.x = TRUE)` |

Each verb takes a table first and returns a new table, so they fit in a pipe. The original does not change. Column names are written without quotes.

```r
library(dplyr)

orders <- tibble(
  city = c("Pune", "Delhi", "Pune", "Goa"),
  total = c(40, 25, 60, NA)
)

report <- orders |>
  filter(!is.na(total)) |>
  group_by(city) |>
  summarise(orders = n(), total = sum(total)) |>
  arrange(desc(total))
```

`report` then holds this table:

| city | orders | total |
|---|---|---|
| Pune | 2 | 100 |
| Delhi | 1 | 25 |

`group_by` does not change the values. It marks the groups, and the following verbs work inside each one. `n()` counts rows. A `mutate` after `group_by` is computed per group too, so call `ungroup()` when you are done, or a later step gives a surprising result. Newer code writes the group in the call itself: `summarise(total = sum(total), .by = city)`.

A **tibble** is a data frame with stricter habits. It prints only the first rows with the column types, and `orders[, "total"]` stays a table. Code that expects a plain vector there needs `orders$total` or `pull(orders, total)`.

### Change the shape

In **tidy** data, each variable is a column and each row is one observation. Spreadsheets often have one column per month instead.

```r
library(tidyr)

wide <- tibble(shop = c("A", "B"), jan = c(10, 7), feb = c(12, 9))
long <- pivot_longer(wide, c(jan, feb), names_to = "month", values_to = "sales")
back <- pivot_wider(long, names_from = month, values_from = sales)
```

`long` has four rows with the columns `shop`, `month` and `sales`. In that form you can group by month or draw a line per shop. `pivot_wider` goes the other way, which is good for a report.

### Plots with ggplot2

`ggplot2` builds a plot from parts. You give the data, connect columns to visual properties inside `aes()`, and add layers with `+`.

```r
library(ggplot2)

ggplot(long, aes(x = month, y = sales, color = shop, group = shop)) +
  geom_line() +
  geom_point() +
  labs(title = "Sales per shop", x = "Month", y = "Sold items") +
  theme_minimal()

ggsave("sales.png", width = 6, height = 4)
```

The plot shows two lines, one color per shop, with a dot for each month and a legend that R makes by itself. The months appear as feb, jan, because text is sorted alphabetically. Turn `month` into a factor with the right order to fix it. A fixed color belongs outside `aes`: `geom_point(color = "red")`. Inside `aes`, "red" would be read as a category name. `facet_wrap(~ shop)` draws one small plot per shop.

### Which style to choose

Base R has no dependencies and changes very little over the years, so it suits packages and small scripts. The tidyverse reads well for long analyses. `data.table` is the third style, with the form `d[total > 30, .(sum = sum(total)), by = city]`. It is very fast and saves memory on tables with many millions of rows. Follow the style of the project you join, and do not mix all three in one script.

### Exercise

Write the dplyr steps that take `orders` with the columns `city`, `status` and `total`, keep only the status "paid", and return the average total per city, for cities with at least 10 paid orders, highest average first.

### Solution

```r
library(dplyr)

orders |>
  filter(status == "paid") |>
  group_by(city) |>
  summarise(n = n(), average = mean(total)) |>
  filter(n >= 10) |>
  arrange(desc(average))
```

The first `filter` works on single orders and the second on groups. In SQL these are `WHERE` and `HAVING`.

### Key points

- The pipe passes the left result as the first argument on the right.
- `filter` keeps rows, `select` columns, `mutate` adds columns, `summarise` reduces groups.
- Call `ungroup()` after grouped steps, or use `.by`.
- In ggplot2, put columns inside `aes()` and fixed values outside it.

### Questions

Question: What is the difference between mutate and summarise after group_by?
Answer: mutate keeps every row and adds a column, computed inside each group. summarise returns one row per group. So a share of the group total needs mutate, and a table of totals needs summarise.

Question: What does tidy data mean, and why does it help?
Answer: Each variable is a column, each observation is a row, and each value is one cell. Functions for grouping, plotting and modeling expect this form, so the same verbs work on every table. pivot_longer brings a wide table into it.

Question: A ggplot draws all points in a wrong color, and the legend shows the word blue. Why?
Answer: The color was written inside aes, as in aes(color = "blue"). ggplot2 treated the text as a category and gave it the first default color. A fixed color belongs outside aes, as in geom_point(color = "blue").

Question: When would you choose data.table over dplyr?
Answer: When the tables have many millions of rows and speed or memory matters, since data.table can change columns in place and has very fast grouping and joins. For readability in a team that already uses the tidyverse, dplyr is the natural choice.
