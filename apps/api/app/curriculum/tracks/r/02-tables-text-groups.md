---
title: Lists, tables, text and groups
level: intermediate
---

## Lists and data frames
A vector holds values of one type. A real record does not fit in it: an order has a number, a list of items and a yes or no for "paid". R has two answers. A **list** holds elements of any kind and size. A **data frame** is a table, and inside it is a list of columns.

### Lists

```r
visit <- list(id = 7, items = c("tea", "cake"), paid = TRUE)
str(visit)
print(visit$items[2])
print(class(visit["id"]))
print(class(visit[["id"]]))
visit$paid <- NULL
print(names(visit))
```

Output:
```text
List of 3
 $ id   : num 7
 $ items: chr [1:2] "tea" "cake"
 $ paid : logi TRUE
[1] "cake"
[1] "list"
[1] "numeric"
[1] "id"    "items"
```

`str` shows the structure of any object in a few lines. Use it whenever you do not know what a function gave you.

The brackets differ, and this is asked in many interviews. Single brackets keep the container: `visit["id"]` is a shorter list. Double brackets open it: `visit[["id"]]` is the number itself. `visit$id` is the short form of double brackets with a fixed name. When the name is in a variable, you need `visit[[key]]`, since `visit$key` looks for an element that is called "key". Assigning `NULL` removes an element.

### Data frames hold tables

In a data frame, each column is a vector, and all columns have the same length. Different columns can have different types. One row is one record.

```r
orders <- data.frame(
  id = 1:3,
  city = c("Pune", "Delhi", "Pune"),
  total = c(40, 25.5, 60)
)
print(orders)
str(orders)
```

Output:
```text
  id  city total
1  1  Pune  40.0
2  2 Delhi  25.5
3  3  Pune  60.0
'data.frame':	3 obs. of  3 variables:
 $ id   : int  1 2 3
 $ city : chr  "Pune" "Delhi" "Pune"
 $ total: num  40 25.5 60
```

The numbers at the left are row names, not a column. For a large table use `head(orders)`, `nrow(orders)`, `names(orders)` and `summary(orders)` to look around.

### Choose rows and columns

`orders$total` takes one column. `orders[rows, columns]` takes a part of the table. Leave the place after the comma empty to keep all columns.

```r
orders <- data.frame(
  id = 1:3,
  city = c("Pune", "Delhi", "Pune"),
  total = c(40, 25.5, 60)
)
large <- orders[orders$total > 30, c("id", "total")]
print(large)
print(class(orders[, "total"]))
print(class(orders[, "total", drop = FALSE]))

orders$tax <- orders$total * 0.1
print(orders[order(-orders$total), ])
```

Output:
```text
  id total
1  1    40
3  3    60
[1] "numeric"
[1] "data.frame"
  id  city total  tax
3  3  Pune  60.0 6.00
1  1  Pune  40.0 4.00
2  2 Delhi  25.5 2.55
```

Four things are worth remembering.

- The comma matters. `orders[2]` is the second column as a table, while `orders[2, ]` is the second row.
- `orders[, "total"]` gives a plain vector, because R drops the table when only one column is left. Add `drop = FALSE` if the next step needs a data frame.
- Rows keep their old row names after filtering and sorting. `rownames(x) <- NULL` numbers them again.
- If a test gives `NA` for a row, you get a row full of `NA`. Wrap the test in `which()` or use `subset(orders, total > 30)`, which drops those rows.

To change single values, choose them on the left of the arrow: `orders$total[orders$id == 2] <- 30` sets the total of order 2. A new column can come from a test too, as in `orders$big <- orders$total > 30`. If the new column has a wrong length, R stops, except when one value or an exact fraction of the rows can be recycled.

`rbind(a, b)` puts tables with the same columns under each other. `cbind` puts columns side by side and trusts that the rows match, so prefer a join, which is explained two lessons from here.

### Exercise

Build a data frame `stock` with the items tea, rice and salt, the amounts 5, 0 and 12, and the prices 3, 8 and 1. Add a column `value`, which is amount times price. Print the rows that are in stock, highest value first.

### Solution

```r
stock <- data.frame(
  item = c("tea", "rice", "salt"),
  amount = c(5, 0, 12),
  price = c(3, 8, 1)
)
stock$value <- stock$amount * stock$price
present <- stock[stock$amount > 0, ]
print(present[order(-present$value), ])
```

Output:
```text
  item amount price value
1  tea      5     3    15
3 salt     12     1    12
```

The filtered table gets its own name, because `order` must work on the same rows that you index. Using `order(-stock$value)` on the filtered table would point at rows that are no longer there.

### Key points

- A list can mix types and sizes, and a data frame is a list of columns of equal length.
- `x["a"]` keeps the container, `x[["a"]]` and `x$a` give the content.
- Rows come before the comma, columns after it.
- Selecting one column with a comma returns a plain vector unless you add `drop = FALSE`.

### Questions

Question: A function works when you select two columns but breaks when you select only one. What is the likely cause?
Answer: Selecting one column with square brackets returns a plain vector instead of a data frame. Add drop = FALSE to keep it as a table.

Question: What is the difference between single and double square brackets on a list?
Answer: Single brackets return a list that holds the chosen elements. Double brackets return the content of one element. So class(x["a"]) is list, and class(x[["a"]]) is the type of the value inside.

Question: What is a data frame internally?
Answer: It is a list of vectors with equal length, plus column names, row names and the class data.frame. That is why the dollar sign and double brackets work on it, and why each column can have its own type.

Question: How do you sort a data frame by one column in base R?
Answer: Use order to get the row positions and put them before the comma, as in orders[order(orders$total), ]. A minus sign in front of a numeric column, or decreasing = TRUE, reverses the order.

## Text, dates and factors
Three kinds of column need special care: text that people typed, dates, and categories such as "low" and "high". All three look like plain text when you read a file. Treating them as what they are saves hours.

### Clean text

```r
raw <- c(" Tea-12 ", "cake-7", "Rice-30")
clean <- tolower(trimws(raw))
name <- sub("-.*", "", clean)
amount <- as.integer(sub(".*-", "", clean))
print(name)
print(amount)
print(sprintf("%-5s|%3d", name, amount))

note <- "Order 15 of 230"
print(unlist(regmatches(note, gregexpr("[0-9]+", note))))
print(strsplit("a,b,c", ",")[[1]])
```

Output:
```text
[1] "tea"  "cake" "rice"
[1] 12  7 30
[1] "tea  | 12" "cake |  7" "rice | 30"
[1] "15"  "230"
[1] "a" "b" "c"
```

`trimws` removes spaces at the ends. `sub` replaces the first match of a pattern in each element, and `gsub` replaces all of them. `sprintf` builds text from a template: `%s` is text, `%d` a whole number, `%.2f` a number with two decimals, and `-` aligns to the left. `strsplit` returns a list with one element per input, so you need `[[1]]` for a single text.

| Function | Does |
|---|---|
| `paste(a, b)`, `paste0(a, b)` | join with a space, join with nothing |
| `paste(x, collapse = ", ")` | turn a vector into one text |
| `nchar(x)` | number of characters |
| `substr(x, 1, 3)` | characters 1 to 3 |
| `grepl("tea", x)` | does each element match? |
| `startsWith(x, "A")` | does it begin with this text? |

The first argument of `sub`, `gsub` and `grepl` is a **regular expression**, a small language for patterns: `.` is any character, `[0-9]` one digit, `+` one or more, `*` zero or more, `^` the start and `$` the end. A backslash must be doubled inside an R string, so a real dot is `"\\."`. Add `fixed = TRUE` when you mean the plain characters.

### Dates

```r
start <- as.Date("2026-01-30")
due <- as.Date("15/03/2026", format = "%d/%m/%Y")
print(start + 3)
print(due - start)
print(as.numeric(due - start))
print(format(start, "%d.%m.%Y"))
print(seq(start, by = "week", length.out = 3))

from <- as.POSIXct("2026-03-01 09:00", tz = "UTC")
to <- as.POSIXct("2026-03-01 10:30", tz = "UTC")
print(difftime(to, from, units = "mins"))
```

Output:
```text
[1] "2026-02-02"
Time difference of 44 days
[1] 44
[1] "30.01.2026"
[1] "2026-01-30" "2026-02-06" "2026-02-13"
Time difference of 90 mins
```

A **Date** is stored as the number of days since the start of 1970, so you can add and compare. `%d` is the day, `%m` the month and `%Y` a year with four digits. Give the format when it is not year-month-day. A text that does not fit becomes `NA`.

`POSIXct` is a moment in time, stored in seconds. Always name the time zone. When you subtract two moments with a minus sign, R picks the unit itself, sometimes hours and sometimes days. `difftime` with `units` keeps it the same every time.

### Factors store categories

A **factor** is a vector for categories. R stores each value as a whole number and keeps a list of names, called the **levels**. Tables, models and plots use the order of the levels. By default that order is alphabetical, so set it yourself when it has a meaning.

```r
size <- factor(c("low", "high", "low"), levels = c("low", "medium", "high"))
print(table(size))
print(as.integer(size))

f <- factor(c("10", "20", "10"))
print(as.numeric(f))
print(as.numeric(as.character(f)))

ages <- c(5, 18, 70)
groups <- cut(
  ages,
  breaks = c(0, 17, 64, Inf),
  labels = c("child", "adult", "senior")
)
print(as.character(groups))
```

Output:
```text
size
   low medium   high
     2      0      1
[1] 1 3 1
[1] 1 2 1
[1] 10 20 10
[1] "child"  "adult"  "senior"
```

`table` counts each level and shows "medium" with zero, which a plain text column would never do. The best known trap is turning a factor of numbers back into numbers: `as.numeric(f)` gives the internal codes. Go through text first. `cut` makes a factor from numbers. Each group includes its upper end, so 17 is still a child.

Since R 4.0, `data.frame` and `read.csv` leave text as text and no longer turn it into factors. Older scripts can depend on the old behavior. After filtering, unused levels stay, and `droplevels` removes them.

### Exercise

From `codes <- c("A-2026-01-15", "B-2026-03-02")`, build a data frame with the columns `shelf` (the letter) and `day` (a Date). Print the number of days between the two.

### Solution

```r
codes <- c("A-2026-01-15", "B-2026-03-02")
boxes <- data.frame(
  shelf = substr(codes, 1, 1),
  day = as.Date(sub("^[A-Z]-", "", codes))
)
print(boxes)
print(as.numeric(diff(boxes$day)))
```

Output:
```text
  shelf        day
1     A 2026-01-15
2     B 2026-03-02
[1] 46
```

The pattern `^[A-Z]-` removes one capital letter and one dash at the start only, so the dashes in the date stay.

### Key points

- `sub` changes the first match, `gsub` all of them, and patterns are regular expressions unless `fixed = TRUE`.
- Give the format for dates that are not year-month-day, and a time zone for moments.
- A factor is a set of codes with an ordered list of levels.
- Convert a factor of numbers with `as.numeric(as.character(f))`.

### Questions

Question: You convert a factor with the values 10 and 20 to numbers and get 1 and 2. What happened?
Answer: A factor stores codes that point at its levels, and as.numeric returned those codes. Convert the factor to text first and then to numbers.

Question: Why would you use a factor instead of a character column?
Answer: A factor fixes the allowed values and their order. Tables show levels with a count of zero, plots and models follow the order you set, and a value outside the levels becomes NA, so typing errors show up.

Question: Why can subtracting two POSIXct values be dangerous in a script?
Answer: R chooses the unit of the result from its size, so one row may give minutes and another run may give hours. difftime with a fixed units argument, converted with as.numeric, always means the same thing.

Question: What does gsub(".", "", x) do, and how do you remove real dots?
Answer: The dot matches any character, so everything is removed. Use gsub("\\.", "", x) or gsub(".", "", x, fixed = TRUE) to remove only the dots.

## Read, clean and join tables
Most of the work in an analysis happens before any statistics. You read files, repair what is wrong, and combine tables. A mistake here gives a confident wrong answer later, so check the table after every step.

### Read a file

`read.csv("orders.csv")` returns a data frame. The example below reads from a text, so that you can run it without a file. The options are the same.

```r
text <- "id,city,total
1, Pune,40
2,Delhi,n/a
3,Pune,60
3,Pune,60"

orders <- read.csv(text = text, na.strings = c("", "n/a"), strip.white = TRUE)
str(orders)
print(colSums(is.na(orders)))
print(sum(duplicated(orders)))
orders <- orders[!duplicated(orders), ]
print(nrow(orders))
```

Output:
```text
'data.frame':	4 obs. of  3 variables:
 $ id   : int  1 2 3 3
 $ city : chr  "Pune" "Delhi" "Pune" "Pune"
 $ total: int  40 NA 60 60
   id  city total
    0     0     1
[1] 1
[1] 3
```

`na.strings` lists the texts that mean "missing" in this file. Without it, `n/a` would turn the whole column into text. `strip.white` removes the space before Pune. `is.na(orders)` gives a table of `TRUE` and `FALSE`, and `colSums` counts the missing values per column.

| Option | Use |
|---|---|
| `sep = ";"`, `dec = ","` | files from countries that write 3,5 (`read.csv2` sets both) |
| `colClasses = c(zip = "character")` | keep leading zeros in codes |
| `skip = 2` | ignore lines above the header |
| `header = FALSE` | the file has no line with names |
| `fileEncoding = "latin1"` | old files with broken accents |

Codes such as a postal code or a phone number are text, even if they contain only digits. Read as a number, `00415` becomes `415` and the zeros are lost.

### Check, then repair

Work through the same questions each time.

1. Does the number of rows fit what you expect?
2. Does each column have the right type?
3. How many values are missing, and is there a pattern?
4. Are the numbers in a possible range? `range(x, na.rm = TRUE)` shows a negative age at once.
5. Are names spelled in one way? `table(orders$city)` shows "Pune" and "pune" side by side.

Repair in the script and never in the raw file. The script then documents every decision, and you can run it again when a new file comes. Do not replace missing values with 0, because a mean would treat the zeros as real measurements.

### Join two tables

`merge` combines two tables by a shared column, the **key**.

```r
orders <- data.frame(
  id = 1:3, city = c("Pune", "Goa", "Pune"), total = c(40, 25, 60)
)
zones <- data.frame(city = c("Pune", "Delhi"), zone = c("west", "north"))

print(merge(orders, zones, by = "city"))
print(merge(orders, zones, by = "city", all.x = TRUE))
```

Output:
```text
  city id total zone
1 Pune  1    40 west
2 Pune  3    60 west
  city id total zone
1  Goa  2    25 <NA>
2 Pune  1    40 west
3 Pune  3    60 west
```

By default only rows with a match on both sides stay, which is an **inner join**. Goa disappeared without a word. `all.x = TRUE` keeps every row of the first table, a **left join**, and fills the gaps with `NA`. `all.y = TRUE` and `all = TRUE` do the same for the second table and for both. If the key has different names, use `by.x` and `by.y`.

> Compare `nrow` before and after a join. If the key repeats in both tables, every pair is combined, and the table grows. Check with `anyDuplicated(zones$city)`, which is 0 when each key is unique.

### Save results

```r
result <- data.frame(city = c("Goa", "Pune"), total = c(25, 100))
path <- tempfile(fileext = ".csv")
write.csv(result, path, row.names = FALSE)
cat(readLines(path), sep = "\n")
```

Output:
```text
"city","total"
"Goa",25
"Pune",100
```

Without `row.names = FALSE`, the file gets an extra column of row numbers. A CSV file forgets types such as Date and factor. For your own later use, `saveRDS(result, "result.rds")` keeps the object exactly as it is, and `readRDS` brings it back. Spreadsheets and databases need packages, for example `readxl` for Excel files and `DBI` for databases. For files with millions of rows, `fread` from the package `data.table` is far faster than `read.csv`.

### Exercise

Join `people <- data.frame(id = c(1, 2, 3), name = c("Mina", "Omar", "Lena"))` with `payments <- data.frame(id = c(1, 1, 3), amount = c(5, 7, 9))` so that everybody stays. Then print the names of the people who paid nothing.

### Solution

```r
people <- data.frame(id = c(1, 2, 3), name = c("Mina", "Omar", "Lena"))
payments <- data.frame(id = c(1, 1, 3), amount = c(5, 7, 9))
both <- merge(people, payments, by = "id", all.x = TRUE)
print(nrow(both))
print(both$name[is.na(both$amount)])
```

Output:
```text
[1] 4
[1] "Omar"
```

The result has four rows, because Mina paid twice. When you need only the missing people, `people$name[!people$id %in% payments$id]` answers without a join.

### Key points

- Tell `read.csv` which texts mean missing, and read codes as character.
- Check rows, types, missing values, ranges and spelling after each step.
- `merge` keeps only matches by default, and `all.x = TRUE` keeps all rows of the first table.
- Compare the number of rows before and after a join.

### Questions

Question: After a merge your table has more rows than either input. Why?
Answer: The key is repeated in both tables, so every matching pair makes a row. I check the keys with duplicated, and either remove the repeats, summarize one table first, or join on more columns.

Question: How do you make a left join in base R?
Answer: merge(x, y, by = "key", all.x = TRUE). All rows of x stay, and columns from y are NA where there is no match. Without all.x, merge makes an inner join and drops rows without a match.

Question: A zip code column lost its leading zeros after reading a CSV file. How do you fix it?
Answer: read.csv guessed that the column is a number. I read the file again with colClasses set to character for that column, since the original text cannot be restored safely from the number.

Question: Why should cleaning happen in the script and not in the raw file?
Answer: The script records every change, so others can check it, and it can run again on a new file. Edits by hand in the raw file cannot be seen or repeated, and they destroy the original values.

## Group data and apply functions
"What is the total per city?" is the most common question in data work. The pattern is always the same: split the data into groups, apply a function to each, and combine the results. R has several tools for it, and the family of `apply` functions is behind most of them.

### Totals per group

```r
orders <- data.frame(
  id = 1:3, city = c("Pune", "Delhi", "Pune"), total = c(40, 25, 60)
)
print(tapply(orders$total, orders$city, mean))
print(aggregate(total ~ city, data = orders, FUN = sum))

orders$share <- orders$total / ave(orders$total, orders$city, FUN = sum)
print(orders)
```

Output:
```text
Delhi  Pune
   25    50
   city total
1 Delhi    25
2  Pune   100
  id  city total share
1  1  Pune    40   0.4
2  2 Delhi    25   1.0
3  3  Pune    60   0.6
```

`tapply` returns a named vector. `aggregate` returns a data frame, and `total ~ city` is a **formula** that reads "total by city". `ave` gives back one value for each row, the result of its group, which is what you need for shares and for differences from the group mean.

For more than one result per group, split the table yourself:

```r
orders <- data.frame(
  id = 1:3, city = c("Pune", "Delhi", "Pune"), total = c(40, 25, 60)
)
parts <- split(orders, orders$city)
rows <- lapply(parts, function(part) {
  data.frame(city = part$city[1], orders = nrow(part), total = sum(part$total))
})
print(do.call(rbind, rows))
```

Output:
```text
       city orders total
Delhi Delhi      1    25
Pune   Pune      2   100
```

`split` makes a list with one data frame per city. `do.call(rbind, rows)` calls `rbind` with all elements of the list as its arguments.

### Choose an apply function

| Function | Input | Result |
|---|---|---|
| `lapply(x, f)` | vector or list | always a list |
| `sapply(x, f)` | vector or list | simplified if possible |
| `vapply(x, f, model)` | vector or list | the type of `model`, or an error |
| `Map(f, a, b)` | several inputs in step | a list |
| `apply(m, 1, f)` | a matrix | one result per row (2 means per column) |

`sapply` guesses, so its type depends on the data. With an empty input it returns an empty list, and code that worked for months then breaks. `vapply` makes you state the type and length of each result.

```r
words <- c("tea", "coffee")
print(vapply(words, nchar, integer(1), USE.NAMES = FALSE))
print(class(sapply(list(), nchar)))
print(class(vapply(list(), nchar, integer(1))))

result <- tryCatch(
  vapply(list("a", 1), function(v) v, character(1)),
  error = function(e) "wrong type"
)
print(result)

print(unlist(Filter(function(w) nchar(w) > 3, words)))
print(Reduce(`+`, 1:4, accumulate = TRUE))
```

Output:
```text
[1] 3 6
[1] "list"
[1] "integer"
[1] "wrong type"
[1] "coffee"
[1]  1  3  6 10
```

`tryCatch` catches the error here so that the script goes on. `Filter` keeps the elements that pass a test, and `Reduce` combines elements step by step. The backquotes around `+` let you name an operator as a function.

These functions are not much faster than a `for` loop. Their gain is clarity: `lapply` says "the same thing to each element, and no step depends on another".

### Matrices

A **matrix** is a vector with rows and columns, so all its values have one type. It is filled column by column.

```r
sales <- matrix(c(3, 5, 2, 8, 1, 4), nrow = 2)
print(sales)
print(rowSums(sales))
print(apply(sales, 2, max))
print(dim(t(sales)))
```

Output:
```text
     [,1] [,2] [,3]
[1,]    3    2    1
[2,]    5    8    4
[1]  6 17
[1] 5 8 4
[1] 3 2
```

`t` swaps rows and columns, `%*%` is the matrix product, and `*` multiplies element by element. Do not call `apply` on a data frame with mixed types. It turns the table into a matrix first, and one text column makes everything text.

### Exercise

With `scores <- list(Mina = c(8, 9), Omar = c(5, 7, 6), Lena = numeric(0))`, print the number of scores per person, and then the mean per person, with `NA` when there are none. The result must always be a numeric vector.

### Solution

```r
scores <- list(Mina = c(8, 9), Omar = c(5, 7, 6), Lena = numeric(0))
print(lengths(scores))
average <- vapply(
  scores,
  function(s) if (length(s) == 0) NA_real_ else mean(s),
  numeric(1)
)
print(average)
```

Output:
```text
Mina Omar Lena
   2    3    0
Mina Omar Lena
 8.5  6.0   NA
```

`NA_real_` is the missing value of type double. A plain `NA` is logical. `vapply` would accept it here, but writing the exact type makes the intention clear. Without the test, `mean(numeric(0))` gives `NaN`.

### Key points

- Group work is split, apply, combine. `tapply`, `aggregate` and `ave` cover most cases.
- `lapply` always returns a list, and `vapply` returns the type you state or stops.
- `sapply` guesses the type of its result, which is fine at the console and risky in scripts.
- A matrix has one type and is stored column by column.

### Questions

Question: Why is vapply safer than sapply in code that runs without anyone watching?
Answer: sapply guesses the type of its result from the data, so an empty or unusual input can return a list instead of a vector. vapply always returns the type you state, or it stops with a clear error.

Question: How do you add a column with the group average to every row in base R?
Answer: Use ave, as in df$avg <- ave(df$total, df$city). It returns a vector as long as the input, with the group result repeated for each row. tapply and aggregate give one value per group, which you would have to merge back.

Question: What goes wrong when you call apply on a data frame with a text column?
Answer: apply converts the data frame to a matrix, and a matrix has one type. The text column makes every value text, so numeric functions fail or compare as text. Use lapply over the columns, or select the numeric columns first.

Question: Are the apply functions faster than for loops?
Answer: Not by much, because both call an R function for each element. The large gain comes from vectorized functions such as rowSums, whose loop runs in compiled code. The apply functions are mainly a clearer way to say what happens.
