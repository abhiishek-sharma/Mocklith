---
title: A project and interview preparation
level: advanced
---

## Project: a sales report from raw files
You will now build a small program that a shop owner could run every month. It reads a file with sales, refuses to guess when the data is bad, calculates totals, and prints a report. The code is split so that each part can be tested alone.

### Plan the parts

Write down the steps before the code.

1. Read the file and check that the needed columns exist.
2. Convert types, and put aside the rows that cannot be used.
3. Summarize per shop and month.
4. Print the report, with the number of rows that were left out.

Only the last step prints. All others return values. That is what makes them easy to test. The folder looks like this:

```text
sales-report/
  data/sales.csv
  R/read.R
  R/summarize.R
  report.R
  tests/testthat/test-read.R
  renv.lock
```

### Read and check

```r
read_sales <- function(file) {
  sales <- read.csv(file, na.strings = c("", "NA"), strip.white = TRUE)
  gone <- setdiff(c("date", "shop", "total"), names(sales))
  if (length(gone) > 0) {
    stop("missing columns: ", paste(gone, collapse = ", "))
  }
  sales$date <- as.Date(sales$date, format = "%Y-%m-%d")
  sales$shop <- tolower(sales$shop)
  bad <- is.na(sales$date) | is.na(sales$total) | sales$total < 0
  list(rows = sales[!bad, ], skipped = sales[bad, ])
}

lines <- c(
  "date,shop,total",
  "2026-01-05,North,120",
  "2026-01-19,north,80",
  "2026-02-02,South,200",
  "2026-02-30,South,50",
  "2026-02-09,North,150",
  "2026-02-16,South,"
)
result <- read_sales(textConnection(lines))
print(result$rows)
print(nrow(result$skipped))

wrong <- textConnection(c("day,shop,total", "1,North,5"))
print(tryCatch(read_sales(wrong), error = conditionMessage))
```

Output:
```text
        date  shop total
1 2026-01-05 north   120
2 2026-01-19 north    80
3 2026-02-02 south   200
5 2026-02-09 north   150
[1] 2
[1] "missing columns: date"
```

`textConnection` lets a text act as a file, so tests need no real files. Two rows are put aside. February 30 does not exist, so `as.Date` gave `NA`, and the last row has no total. The function returns them as well, because the caller must be able to say how much is missing. A report that drops rows in silence is worse than one that fails.

The function also makes "North" and "north" the same shop. Every such rule belongs in this one place, so that the rest of the code sees clean data only.

### Summarize

```r
by_month <- function(sales) {
  month <- format(sales$date, "%Y-%m")
  tapply(sales$total, list(sales$shop, month), sum, default = 0)
}

by_shop <- function(sales) {
  totals <- sort(tapply(sales$total, sales$shop, sum), decreasing = TRUE)
  data.frame(
    shop = names(totals),
    total = as.numeric(totals),
    share = as.numeric(100 * totals / sum(totals))
  )
}

sales <- data.frame(
  date = as.Date(c("2026-01-05", "2026-01-19", "2026-02-02", "2026-02-09")),
  shop = c("north", "north", "south", "north"),
  total = c(120, 80, 200, 150)
)
print(by_month(sales))
shops <- by_shop(sales)
cat(sprintf("%-6s %8.2f %5.1f%%\n", shops$shop, shops$total, shops$share), sep = "")
```

Output:
```text
      2026-01 2026-02
north     200     150
south       0     200
north    350.00  63.6%
south    200.00  36.4%
```

`tapply` with a list of two groups gives a matrix, with shops as rows and months as columns. `default = 0` fills the months without sales. Without it, they would be `NA`. In `sprintf`, `%5.1f` is a number with one decimal in five places, and `%%` prints a percent sign. `sprintf` is vectorized, so one call makes all lines.

### Put it together

`report.R` is the only file that touches the outside world:

```r
source("R/read.R")
source("R/summarize.R")

args <- commandArgs(trailingOnly = TRUE)
if (length(args) != 1) {
  message("usage: Rscript report.R FILE")
  quit(status = 2)
}

data <- read_sales(args[1])
shops <- by_shop(data$rows)
cat("Rows used:", nrow(data$rows), "\n")
cat("Rows left out:", nrow(data$skipped), "\n\n")
cat(sprintf("%-6s %8.2f %5.1f%%\n", shops$shop, shops$total, shops$share), sep = "")

png("sales.png", width = 1200, height = 800, res = 150)
barplot(shops$total, names.arg = shops$shop, ylab = "Total sales")
invisible(dev.off())
```

Run it with `Rscript report.R data/sales.csv`. `quit(status = 2)` tells the terminal or the scheduler that the call was wrong. `invisible` hides the text that `dev.off()` would print.

### Test the edges

Before you call it finished, try the cases that will really come: an empty file with only a header, one shop, a negative total, a date in another format, a file that does not exist. For each one, decide whether the right answer is an error or a counted row, and write a test for it.

A next version could be written with R Markdown or Quarto. These tools mix text and R code in one document and produce an HTML page or a PDF, with tables and plots that are always up to date.

### Exercise

Add a function `best_month(sales)` that returns the month with the highest total over all shops, as text like `"2026-02"`. For the four rows above, the result is `"2026-02"`.

### Solution

```r
best_month <- function(sales) {
  if (nrow(sales) == 0) return(NA_character_)
  totals <- tapply(sales$total, format(sales$date, "%Y-%m"), sum)
  names(totals)[which.max(totals)]
}

sales <- data.frame(
  date = as.Date(c("2026-01-05", "2026-01-19", "2026-02-02", "2026-02-09")),
  total = c(120, 80, 200, 150)
)
print(best_month(sales))
print(best_month(sales[0, ]))
```

Output:
```text
[1] "2026-02"
[1] NA
```

January has 200 and February 350. If two months are equal, `which.max` returns the first, so say that in the description of the function.

### Key points

- Separate reading, calculating and printing, and let only the last part touch the outside world.
- Return the rows that you could not use, and report their number.
- `textConnection` lets you test file code without files.
- Exit with a status that is not 0 when a script fails.

### Questions

Question: How do you structure an R script that will run every month without you?
Answer: I split it into functions that read, check, calculate and report, and a short main script that calls them. Bad input stops it with a clear message and a status that is not 0. Versions are fixed with renv, and tests cover the odd inputs.

Question: Your report drops rows with invalid dates. What else must it do?
Answer: It must say how many rows were left out and why, and ideally keep them in a file. If the share is large, it should stop. Otherwise the reader trusts totals that are too low.

Question: How would you test a function that reads a CSV file?
Answer: Let it take a connection or a path, and pass a textConnection or a temporary file with a few lines. The tests cover a normal file, an empty one, a missing column and a bad value, and they check both the result and the error message.

## R interview preparation
R interviews come in three kinds. For a data analyst, you work on a table and explain what you find. For a statistics role, you choose and defend a method. For a developer role, you explain how R works and how you ship code. This lesson collects the traps that all three use, and then walks through longer questions.

### Read the code, say the result

Interviewers like short programs with a surprise. Cover the output, say it aloud, and explain why.

```r
x <- c(3, 1, 2)
x[5] <- 9
print(x)
print(length(list(1, NULL, NA)))
print(TRUE + TRUE)
print("10" < 9)
print(seq(2, 10, length.out = 3))
f <- function(a, b = a * 2) { a <- 100; b }
print(f(1))
print(nchar(NA))
```

Output:
```text
[1]  3  1  2 NA  9
[1] 3
[1] 2
[1] TRUE
[1]  2  6 10
[1] 200
[1] 2
```

- Assigning past the end makes the vector longer and fills the gap with `NA`.
- `list(1, NULL, NA)` keeps the `NULL` as an element. `c(1, NULL, NA)` would drop it.
- `"10" < 9` compares as text, because one side is text. The character 1 comes before 9.
- The default `a * 2` is evaluated when `b` is first used, and by then `a` is 100.
- `nchar(NA)` is 2, since a logical `NA` is turned into the text "NA". `nchar(NA_character_)` gives `NA_integer_` for normal characters.

### Pairs that are easy to confuse

| Pair | Difference |
|---|---|
| `sort` and `order` | values, positions |
| `[` and `[[` | keeps the container, gives the content |
| `sapply` and `vapply` | guesses the type, checks the type |
| `&` and `&&` | element by element, single values |
| `library` and `require` | stops if the package is missing, returns `FALSE` with a warning |
| `==`, `all.equal` and `identical` | per element, nearly equal, exactly the same object content |
| `paste` with `sep` and `collapse` | between the arguments, between the elements of the result |
| `matrix` and `data.frame` | one type, one type per column |
| `source` and `library` | runs a script file, loads a package |

### Longer question: explain a wrong average

"Your colleague's script reports an average order of 0. The file looks fine. What do you do?" A strong answer goes from data to code in steps.

1. Look at the structure with `str(orders)`. If `total` is text or a factor, the numbers may be codes.
2. Count the missing values and look at the range. Somebody may have replaced missing values with 0.
3. Run the script line by line on a few rows, and compare with a result worked out by hand.
4. Check joins by comparing the number of rows before and after.
5. When the cause is found, add a check to the script that would have caught it.

### Longer question: compare two groups

"Customers in group B saw a new page. Did they spend more?" First ask how the groups were made. If people were assigned at random, a difference can be caused by the page. If they chose it themselves, other reasons are possible. Then look at both distributions, since spending is usually skewed, with many zeros and a few very large orders. With large groups, `t.test` on the means still works well. With small ones, use a rank test or a bootstrap, which resamples the data many times. Report the difference with a confidence interval, and say whether it is large enough to matter for the business.

### Longer question: a slow report

"The report needs 40 minutes and the data doubles every year." Profile first. Typical findings are `rbind` in a loop, a join on repeated keys that creates millions of rows, and a file read again in each step. Fix these, then consider `data.table`, and then move the grouping into the database, so that R receives the summary only.

### What to have ready

- One project that you can explain in two minutes: the question, the data, the method, the result, and what you would do better.
- One bug that took you long, and how you found it.
- Your opinion on base R and the tidyverse, with reasons and not as a belief.
- Three questions for them, such as how analyses are reviewed and how results reach users.

When you code in front of somebody, say what you expect before you run a line. Check `str` and `nrow` after each step. Interviewers value that habit more than speed.

### Exercise

Without a loop, write `second_largest(x)` that returns the second largest **distinct** value, or `NA` if there is none. Missing values are ignored. `second_largest(c(4, 9, 9, 7, NA))` returns 7.

### Solution

```r
second_largest <- function(x) {
  values <- sort(unique(x), decreasing = TRUE)
  values[2]
}
print(second_largest(c(4, 9, 9, 7, NA)))
print(second_largest(c(5, 5)))
```

Output:
```text
[1] 7
[1] NA
```

`sort` drops missing values by default, and a position after the end gives `NA`. Say both facts in an interview, so that they do not look like luck.

### Key points

- Explain surprises by the rule behind them: coercion, laziness, recycling, dropping.
- Start every data question with `str`, missing values, ranges and row counts.
- For a comparison, ask how the groups were made before you pick a test.
- For a slow script, profile before you propose a package.

### Questions

Question: What is the difference between library and require?
Answer: library stops with an error if the package is not installed. require gives a warning and returns FALSE, so the script goes on and fails later at a confusing place. Use library in scripts, and requireNamespace to test whether an optional package exists.

Question: What does identical check that == does not?
Answer: identical compares two whole objects, including type and attributes, and returns one TRUE or FALSE. == compares element by element, converts types and gives NA for missing values. So 1L == 1 is TRUE, and identical(1L, 1) is FALSE.

Question: How do you handle missing data in an analysis?
Answer: I count it, look for a pattern, and ask why it is missing. If few values are missing at random, dropping them is often fine. If the gaps depend on the value or the group, dropping them biases the result, so I use a model based method such as multiple imputation and report what I did.

Question: You must review an R script from a colleague. What do you look for?
Answer: Whether it runs from a fresh session with relative paths, and whether the seed and package versions are fixed. Then joins without row checks, na.rm used without a count, sapply where a type matters, and objects that grow in loops. I also check that results come from code and not from edits by hand.

Question: When would you choose R over Python for a project?
Answer: When the core of the work is statistics, plots or reports, because R has the methods and the formula language built in, and new methods often appear there first. If the result must live inside a larger application, or the team works in Python, I would choose Python. The skills of the team usually decide.
