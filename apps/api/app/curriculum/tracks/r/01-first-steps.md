---
title: First steps with R
level: basic
---

## Run R and read its output
R is a language made for working with data. Statistics, tables and plots are part of the language itself, not something you add later. You type a line, R answers, and you decide what to ask next. When the steps are right, you save them in a script, so that anyone can repeat the same analysis tomorrow.

### Install and start

R itself is a program that you install once. Most people also install RStudio, an editor made for R. It shows four things side by side: your script, the console, the objects you have made, and your plots. R works the same without it.

There are two ways to run code.

- The **console** runs one line at a time and prints the result. Start it by typing `R` in a terminal, or use the console inside RStudio. Leave it with `q()`.
- A **script** is a text file that ends in `.R`. Run a whole file with `Rscript report.R`.

```r
# Minutes needed for three runs
minutes <- c(32, 28, 41)
average <- mean(minutes)

print(average)
print(round(average, 1))
cat("Runs:", length(minutes), "\n")
```

Output:
```text
[1] 33.66667
[1] 33.7
Runs: 3
```

Everything after `#` is a comment. The arrow `<-` stores a value under a name. `c()` combines values into one object, and `mean()`, `round()` and `length()` are functions that you call with round brackets. `=` also assigns, but R code by habit uses `<-` for assignment and keeps `=` for naming arguments, as in `round(average, digits = 1)`.

### What the [1] means

`print` shows a value the way R sees it, and `[1]` is the position of the first item on that line. It becomes useful when the output needs more than one line.

```r
print(101:125)
```

Output:
```text
 [1] 101 102 103 104 105 106 107 108 109 110 111 112 113 114 115 116 117 118 119
[20] 120 121 122 123 124 125
```

`101:125` makes all whole numbers from 101 to 125. The second line starts with item 20. In the console you can leave `print` out, because R prints the result of each line by itself. Inside a loop or a function you must call `print`. By default it shows about 7 digits, but the stored number has more.

`cat` is different. It writes plain text with no position and no quotes, and it adds no line end, so you write `"\n"` yourself. Use `print` to look at a value and `cat` to write a message.

### Find help

| You want to | Type |
|---|---|
| read the page of a function | `?mean` |
| search all help pages | `??"standard deviation"` |
| run the examples of a function | `example(mean)` |
| see the arguments of a function | `args(round)` |
| see the structure of an object | `str(x)` |

A help page has fixed parts. **Usage** shows the arguments and their default values, **Value** says what comes back, and **Examples** at the end can be copied and run.

### Packages

A **package** is a set of functions that somebody shares. Most come from CRAN, the main public archive, where each package must pass a set of checks. Installing and loading are two separate steps.

```r
install.packages("dplyr")   # once for each computer
library(dplyr)              # in each script that uses it
dplyr::filter(orders, total > 30)
```

The form `package::function` names the source of a function. It helps when two packages use the same name, because the package that was loaded last hides the earlier one. Do not put `install.packages` in a script that others run, since it changes their computer without asking.

### Keep your work repeatable

When you quit, R offers to save the **workspace**, which is all the objects in memory. Say no, and switch the option off in RStudio. Otherwise old objects come back in the next session, and a script can seem to work only because of something you typed last week. The script and the raw data are the real record. Restart R often and run the script from the top.

R looks for files in the **working directory**, which `getwd()` shows. Start R in the project folder and use paths such as `"data/orders.csv"`. A full path to your own home folder breaks on every other computer.

### Exercise

A shop sold 14, 9, 20 and 17 cups of tea on four days. Store the numbers, print the total, and then use `cat` to print `Best day: 20 cups`, with the 20 worked out by R.

### Solution

```r
cups <- c(14, 9, 20, 17)
print(sum(cups))
cat("Best day:", max(cups), "cups\n")
```

Output:
```text
[1] 60
Best day: 20 cups
```

`cat` puts one space between its pieces, so the text needs no extra spaces.

### Key points

- `print` shows a value with its positions, and `cat` writes plain text.
- `install.packages` is needed once per computer, and `library` once per session.
- `package::name` calls a function from one exact package.
- Keep scripts and raw data, not a saved workspace, and restart R often.

### Questions

Question: What does the [1] in R output mean?
Answer: It is the position of the first item on that line. A single number is a vector with one item, so it prints with [1]. In a long vector, each new line starts with the position of its first item.

Question: What is the difference between install.packages and library?
Answer: install.packages downloads a package to the computer and is needed once. library loads an installed package into the current session, so every script that uses the package calls it.

Question: A script works on your computer but fails for a colleague with "object not found". What do you suspect first?
Answer: The script uses an object that exists only in my saved workspace. I restart R with an empty workspace, run the script from the top, and add the missing step. I also check for full file paths and packages that the script never loads.

## Vectors are the basic unit
In many languages you write a loop to change every number in a list. In R you write one expression, because the basic object is already a whole row of values. It is called a **vector**. R has no single numbers: the value `5` is a vector of length one.

### Whole vectors at once

An operation works on every element. This is called **vectorized** code. It is short, and it is fast because the loop runs inside R in compiled code.

```r
x <- c(5, 12, 30, 8)
print(x * 2)
print(x[x > 10])
print(sum(x > 10))
print(x + c(100, 200))
```

Output:
```text
[1] 10 24 60 16
[1] 12 30
[1] 2
[1] 105 212 130 208
```

`x > 10` gives four logical values: `FALSE TRUE TRUE FALSE`. Inside square brackets they pick the elements where the value is `TRUE`. In `sum`, each `TRUE` counts as 1, so the sum tells you how many elements passed the test. In the same way, `mean(x > 10)` gives the share that passed.

### Recycling

The last line above adds a vector of two to a vector of four. R repeats the shorter one until it is long enough: 100, 200, 100, 200. This is **recycling**. It is what makes `x * 2` work, since 2 is a vector of length one.

It can also hide a mistake. R warns you only when the longer length is not a multiple of the shorter one. So adding 6 values to 12 values by accident passes in silence. In code that matters, check first with `stopifnot(length(a) == length(b))`.

### Make a vector

```r
print(seq(0, 1, by = 0.25))
print(rep(c("a", "b"), times = 2))
print(rep(c("a", "b"), each = 2))
print(numeric(3))
print(10:7)
```

Output:
```text
[1] 0.00 0.25 0.50 0.75 1.00
[1] "a" "b" "a" "b"
[1] "a" "a" "b" "b"
[1] 0 0 0
[1] 10  9  8  7
```

`numeric(3)` makes a vector of zeros, which is useful when you want to fill it later. The colon also counts down. That is a trap: when `n` is 0, `1:n` gives 1 and 0, not an empty vector. Use `seq_len(n)` or `seq_along(x)` in loops, because they give nothing when there is nothing.

### Pick elements

Positions start at 1. There are four ways to choose.

| You write | You get |
|---|---|
| `x[2]`, `x[c(1, 3)]` | elements at those positions |
| `x[-1]` | everything except position 1 |
| `x[x > 10]` | elements where the test is `TRUE` |
| `x["tea"]` | the element with that name |

A position after the end gives `NA`, not an error. Position 0 gives nothing. Note that `-1` does not mean "the last element" as it does in some languages. For the last one, write `x[length(x)]` or `tail(x, 1)`.

Elements can have names. They print above the values and make a vector a small lookup table.

```r
price <- c(tea = 4, rice = 10, salt = 2)
print(price["rice"])
print(unname(price[c("salt", "tea")]))
price["tea"] <- 5
print(names(price)[price == max(price)])
```

Output:
```text
rice
  10
[1] 2 4
[1] "rice"
```

### Useful vector functions

| Function | Does |
|---|---|
| `sort(x)`, `rev(x)` | sorted values, reversed values |
| `order(x)` | the positions that would sort `x` |
| `which(test)`, `which.max(x)` | positions where the test is true, position of the largest |
| `cumsum(x)`, `diff(x)` | running total, differences between neighbors |
| `unique(x)`, `duplicated(x)` | values without repeats, marks for repeats |
| `a %in% b` | for each item of `a`, is it in `b`? |
| `any(test)`, `all(test)` | is at least one true, are all true |
| `range(x)`, `length(x)` | smallest and largest, number of elements |

`sort` returns values, and `order` returns positions. You need `order` when one vector decides the order of another, for example names sorted by score: `names[order(score)]`.

Use `%in%` when you compare with several values. `x == c(1, 2)` does not ask "is it 1 or 2". It recycles the pair and compares item by item, which gives wrong answers.

### Exercise

You have `steps <- c(Mon = 4200, Tue = 8100, Wed = 7600, Thu = 9900)`. Print the names of the days above the average, and then the days from most steps to fewest.

### Solution

```r
steps <- c(Mon = 4200, Tue = 8100, Wed = 7600, Thu = 9900)
print(names(steps)[steps > mean(steps)])
print(names(steps)[order(steps, decreasing = TRUE)])
```

Output:
```text
[1] "Tue" "Wed" "Thu"
[1] "Thu" "Tue" "Wed" "Mon"
```

The average is 7450. Both lines build something from `steps`, a test or a list of positions, and use it to choose from the names.

### Key points

- A single value is a vector of length one, and operations work on whole vectors.
- R recycles the shorter vector, and it warns only when the lengths do not divide evenly.
- `x[-1]` drops the first element, it does not take the last.
- `sort` gives values, `order` gives positions.
- Use `seq_along(x)` in place of `1:length(x)`.

### Questions

Question: What is recycling, and when can it hide a mistake?
Answer: R repeats the shorter vector until it matches the longer one. If the longer length is a multiple of the shorter, there is no warning, so adding a vector of the wrong length can give wrong numbers without any sign.

Question: How do you count how many values in a vector are above 100?
Answer: Use sum(x > 100). The comparison gives TRUE and FALSE, and sum counts each TRUE as 1. mean(x > 100) gives the share. If values can be missing, add na.rm = TRUE.

Question: Why is 1:length(x) risky in a loop?
Answer: When x is empty, its length is 0 and 1:0 gives the two values 1 and 0. The loop then runs twice with positions that do not exist. seq_along(x) gives an empty sequence, so the loop does not run.

Question: What is wrong with x == c("a", "b") when you want all items that are a or b?
Answer: The pair is recycled along x, so item 1 is compared with a, item 2 with b, and so on. Some matches are missed. x %in% c("a", "b") tests every item against both values.

## Types, coercion and missing values
Data from the real world is never clean. A price column holds the word "unknown", a sensor misses a reading, a number is stored as text. To work with such data you must know which types R has, when it converts one to another without asking, and how it marks a value that is not there.

### The basic types

Every element of a vector has the same type. `typeof()` tells you which.

| Type | Example | Notes |
|---|---|---|
| logical | `TRUE`, `FALSE` | results of tests |
| integer | `5L`, `1:3` | whole numbers, the `L` asks for one |
| double | `5`, `2.5`, `1e6` | decimal numbers, the default |
| character | `"tea"` | text in single or double quotes |

Two more exist, complex numbers and raw bytes, but you will rarely meet them. People say **numeric** for integer and double together.

If you combine types, R converts all elements to the most flexible one: logical, then integer, then double, then character. This is **coercion**.

```r
print(c(1, "a", TRUE))
print(c(1.5, TRUE, FALSE))
print(typeof(c(1L, 2.5)))
print(as.integer("42") + 1L)
```

Output:
```text
[1] "1"    "a"    "TRUE"
[1] 1.5 1.0 0.0
[1] "double"
[1] 43
```

One stray word therefore turns a whole column into text. `as.numeric()` converts back. A text that is not a number becomes `NA`, with the warning "NAs introduced by coercion". Never ignore that warning: look at the values that failed.

### Number details

| Operator | Meaning | Example |
|---|---|---|
| `/` | division, never drops the fraction | `7 / 2` is 3.5 |
| `%/%` | whole part, rounded down | `-7 %/% 2` is -4 |
| `%%` | remainder | `-7 %% 2` is 1 |
| `^` | power | `2^10` is 1024 |

Doubles are stored in binary, so many decimal fractions are only close. Compare them with a tolerance and not with `==`.

```r
print(0.1 + 0.2 == 0.3)
print(isTRUE(all.equal(0.1 + 0.2, 0.3)))
print(round(c(0.5, 1.5, 2.5)))
print(1 / 0)
print(is.nan(0 / 0))
```

Output:
```text
[1] FALSE
[1] TRUE
[1] 0 2 2
[1] Inf
[1] TRUE
```

`round` sends a half to the even neighbor. This avoids always pushing sums up, but it surprises people. `Inf` is infinity, and `NaN` means "not a number", the result of a calculation without an answer.

### Missing values with NA

`NA` marks a value that is missing. Most calculations with it give `NA`, because R cannot know the answer. So `mean(x)` is `NA` if a single element is missing, until you add `na.rm = TRUE`. Do that on purpose, after you have checked how many values are missing and why.

```r
x <- c(4, NA, 8)
print(mean(x))
print(mean(x, na.rm = TRUE))
print(sum(is.na(x)))
print(x[x > 5])
print(x[which(x > 5)])
print(length(NULL))
```

Output:
```text
[1] NA
[1] 6
[1] 1
[1] NA  8
[1] 8
[1] 0
```

Comparing with `NA` also gives `NA`, so `x == NA` never finds anything. Use `is.na(x)`. A test that is `NA` inside square brackets returns an extra element that is `NA`, and `which()` avoids that, because it keeps only the positions that are really `TRUE`.

Sometimes the answer is known in spite of the gap. `NA & FALSE` is `FALSE`, and `NA | TRUE` is `TRUE`, since the missing value cannot change the result.

`NULL` is something else: it means there is no object at all, and it has length zero. `NA` holds a place in a vector, `NULL` does not. So `c(1, NULL, 3)` has two elements and `c(1, NA, 3)` has three.

### Logical operators

`!` means not. `&` and `|` work element by element on vectors. `&&` and `||` take one value on each side and stop as soon as the answer is known, so they belong in `if`. Since R 4.3 they give an error when a side has more than one element.

### Exercise

A form returned `answers <- c("12", "9", "none", "15")`. Convert it to numbers, print how many could not be converted, and print the average of the rest.

### Solution

```r
answers <- c("12", "9", "none", "15")
values <- suppressWarnings(as.numeric(answers))
print(sum(is.na(values)))
print(answers[is.na(values)])
print(mean(values, na.rm = TRUE))
```

Output:
```text
[1] 1
[1] "none"
[1] 12
```

The warning is switched off here only because the next two lines report the same problem in a better way: they show the count and the text that failed.

### Key points

- A vector has one type, and mixing types converts everything to the most flexible one.
- Compare decimal numbers with `all.equal` inside `isTRUE`, not with `==`.
- `NA` means unknown, so comparing anything with it gives `NA`.
- `NA` keeps its place in a vector, while `NULL` is no object at all.
- Use `&&` in `if` and `&` on vectors.

### Questions

Question: Why does x == NA not find the missing values?
Answer: NA means unknown, so comparing anything with it gives NA and not TRUE. Use is.na, which returns TRUE for each missing element.

Question: What is the difference between NA, NaN and NULL?
Answer: NA is a missing value that holds a place in a vector. NaN is the result of a calculation with no answer, such as 0 / 0, and is.na is TRUE for it as well. NULL is an empty object of length zero, so it disappears when you combine it with other values.

Question: You read a file and a price column has the type character. What happened, and what do you do?
Answer: At least one entry is not a number, such as a word or a currency sign, so the whole column became text. I convert with as.numeric, list the entries that became NA, and decide for each kind whether to repair it or to treat it as missing.

Question: What does round(2.5) return in R, and why?
Answer: It returns 2. R rounds a half to the even neighbor, so that rounding many halves does not push the total in one direction.

## Functions, conditions and loops
Once you have written the same five lines three times, you want a name for them. A **function** gives you that name. Conditions and loops then let the code decide what to do and how often.

### Write a function

```r
shipping <- function(weight, express = FALSE) {
  if (weight <= 0) {
    stop("weight must be positive")
  }
  base <- if (weight < 2) 4 else 7
  if (express) base * 2 else base
}

print(shipping(1))
print(shipping(5, express = TRUE))
print(shipping(express = TRUE, weight = 1))
```

Output:
```text
[1] 4
[1] 14
[1] 8
```

`function(...)` creates a function, and the arrow gives it a name, as with any other value. `express` has a default, so callers may leave it out. Arguments are matched by name first and then by position. A good habit is to give the main data by position and every option by name.

A function returns the value of its last expression. You can call `return(value)` to leave early, but at the end it is not needed. `if` also gives a value, which is why `base` can take its result directly. `stop` ends the function with an error.

A short function without a name, called an **anonymous function**, can be written as `function(x) x + 1` or, since R 4.1, as `\(x) x + 1`.

The special argument `...` collects any further arguments, often to pass them on to another function:

```r
report <- function(label, ...) {
  cat(label, format(mean(c(...)), nsmall = 1), "\n")
}
report("Average:", 4, 8, 9)
```

Output:
```text
Average: 7.0
```

### Choose with if, ifelse and switch

`if` needs exactly one `TRUE` or `FALSE`. A test with more than one element is an error since R 4.2, and a test that is `NA` stops with "missing value where TRUE/FALSE needed". For a whole vector, use `ifelse(test, yes, no)`. To choose between named cases, use `switch`.

```r
marks <- c(72, 41, 58)
print(ifelse(marks >= 50, "pass", "fail"))

unit_price <- function(item) {
  switch(item,
    tea = ,
    coffee = 3,
    cake = 5,
    stop("unknown item: ", item)
  )
}
print(unit_price("tea"))
print(unit_price("cake"))
```

Output:
```text
[1] "pass" "fail" "pass"
[1] 3
[1] 5
```

An empty case, such as `tea = ,`, uses the next one. The last entry without a name is the default.

### Loops

`for` walks over the elements of a vector. `while` repeats as long as a test is true. `repeat` runs until `break`. Inside any loop, `next` jumps to the next round.

```r
orders <- c(12, 0, 30, 7)
for (i in seq_along(orders)) {
  if (orders[i] == 0) next
  cat("Order", i, "has", orders[i], "items\n")
}

balance <- 100
years <- 0
while (balance < 150) {
  balance <- balance * 1.1
  years <- years + 1
}
print(years)
```

Output:
```text
Order 1 has 12 items
Order 3 has 30 items
Order 4 has 7 items
[1] 5
```

Before you write a loop, ask whether a vectorized function already does it. `total <- 0; for (v in x) total <- total + v` is just `sum(x)`. A loop is the right tool when each step depends on the one before, as with the balance, or when you do something for its effect, such as writing files.

### Good habits

- Give a function one job and a name that is a verb, such as `read_orders`.
- Check the input at the top with `stop` or `stopifnot`.
- Pass everything in as arguments. A function that quietly uses an object from outside is hard to test.
- Return a value and let the caller print it.

R changes only its own copy of an argument. If a function does `x[1] <- 0`, the caller's `x` stays as it was. To give back a changed object, return it.

### Exercise

A tank holds `capacity` liters. Each day `inflow` liters run in, and each night `leak` liters are lost. Write `days_to_fill(capacity, inflow, leak)` that returns the day on which the tank is full, or `NA` if that never happens. `days_to_fill(100, 30, 5)` returns 4.

### Solution

```r
days_to_fill <- function(capacity, inflow, leak) {
  if (inflow < capacity && inflow <= leak) return(NA)
  level <- 0
  day <- 0
  repeat {
    day <- day + 1
    level <- level + inflow
    if (level >= capacity) return(day)
    level <- level - leak
  }
}

print(days_to_fill(100, 30, 5))
print(days_to_fill(100, 5, 5))
```

Output:
```text
[1] 4
[1] NA
```

Without the first line, the second call would loop for ever. Whenever you write `repeat` or `while`, ask what guarantees that it ends.

### Key points

- A function returns its last expression, and arguments match by name first, then by position.
- `if` takes one value, `ifelse` works on a whole vector.
- Use `seq_along` for positions, and prefer vectorized functions to loops where they fit.
- A function changes only its own copy of an argument, so return the result.

### Questions

Question: What is the difference between if and ifelse?
Answer: if chooses which code to run and needs a single TRUE or FALSE. ifelse takes a logical vector and builds a result of the same length, choosing a value for each element. Using a longer vector in if is an error in current R.

Question: How does R match the arguments of a call to the parameters of a function?
Answer: First by exact name, then by a unique beginning of a name, and then by position for what is left. Relying on partial names is risky, because a new parameter can make them ambiguous, so write names in full.

Question: When is a loop in R the right choice?
Answer: When each step depends on the result of the one before, or when the loop is there for an effect such as writing files. For plain element by element work, a vectorized operation is shorter and usually faster.

Question: A function changes its argument, but the caller sees no change. Why?
Answer: Assigning inside a function changes a local copy. The function has to return the new object, and the caller has to assign it, as in x <- fix(x).
