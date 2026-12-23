---
title: R
group: languages
summary: Work with vectors and data frames, and understand the rules behind R's functions and objects.
aliases: R language, R programming, RStudio
---

# Basic

## Vectors are the basic unit
R has no single numbers. The value `5` is a vector of length one. Most operations work on a whole vector at once, so `x * 2` doubles every element without a loop. Counting starts at 1, and a test such as `x > 10` gives a vector of `TRUE` and `FALSE` that you can use to pick elements. When two vectors have different lengths, R repeats the shorter one. This is called recycling. It is handy with a single number, but it can hide a mistake. R warns you only when the longer length is not a multiple of the shorter one, so a wrong length can pass in silence.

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

Question: What is recycling, and when can it hide a mistake?
Answer: R repeats the shorter vector until it matches the longer one. If the longer length is a multiple of the shorter, there is no warning, so adding a vector of the wrong length can give wrong numbers without any sign.

## Data frames hold tables
A data frame is a table in which each column is a vector and all columns have the same length. Different columns can hold different types. `orders$total` takes one column, and `orders[rows, columns]` takes a part of the table. Leave the place after the comma empty to keep all columns. The comma matters: `orders[2]` means the second column, not the second row. Another trap is that `orders[, "total"]` gives you a plain vector, because R drops the table when only one column is left. Add `drop = FALSE` if the next step needs a data frame.

```r
orders <- data.frame(
  id = 1:3,
  city = c("Pune", "Delhi", "Pune"),
  total = c(40, 25, 60)
)

large <- orders[orders$total > 30, ]
print(large$id)
print(nrow(large))
print(class(orders[, "total"]))
print(class(orders[, "total", drop = FALSE]))
```

Output:
```text
[1] 1 3
[1] 2
[1] "numeric"
[1] "data.frame"
```

Question: A function works when you select two columns but breaks when you select only one. What is the likely cause?
Answer: Selecting one column with square brackets returns a plain vector instead of a data frame. Add drop = FALSE to keep it as a table.

## Missing values with NA
`NA` marks a value that is missing. Most calculations with it give `NA`, because R cannot know the answer. So `mean(x)` is `NA` if a single element is missing, until you add `na.rm = TRUE`. Do that on purpose, after you have checked how many values are missing and why. Comparing with `NA` also gives `NA`, so `x == NA` never finds anything. Use `is.na(x)`. A test with `NA` inside square brackets returns an extra element that is `NA`. `which()` avoids that. `NULL` is something else: it means there is no object at all, and it has length zero.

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

Question: Why does x == NA not find the missing values?
Answer: NA means unknown, so comparing anything with it gives NA and not TRUE. Use is.na, which returns TRUE for each missing element.

# Intermediate

## Choosing an apply function
The apply family runs a function on each element of a vector or list. `lapply` always returns a list. `sapply` tries to simplify the result to a vector or matrix, so its type depends on the data. With an empty input it returns an empty list, and code that worked for months then breaks. `vapply` makes you state the type and length of each result and stops with an error if one does not match, so it is the safer choice in scripts and packages. A `for` loop is fine too, above all when each step depends on the one before. The apply functions are mainly clearer, not much faster.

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
```

Output:
```text
[1] 3 6
[1] "list"
[1] "integer"
[1] "wrong type"
```

Question: Why is vapply safer than sapply in code that runs without anyone watching?
Answer: sapply guesses the type of its result from the data, so an empty or unusual input can return a list instead of a vector. vapply always returns the type you state, or it stops with a clear error.

## Factors store categories
A factor is a vector for categories. R stores each value as a whole number and keeps a list of names, called the levels. Models and plots use the order of the levels, and by default that order is alphabetical, so set it yourself when it has a meaning, such as low, medium, high. The best known trap is turning a factor of numbers back into numbers. `as.numeric(f)` gives the internal codes and not the values you see. Go through text first with `as.numeric(as.character(f))`. Since R 4.0, `data.frame` leaves text as text and no longer turns it into factors by default.

```r
f <- factor(c("10", "20", "10"))
print(as.numeric(f))
print(as.numeric(as.character(f)))

size <- factor(c("low", "high", "low"), levels = c("low", "medium", "high"))
print(paste(levels(size), collapse = ", "))
print(as.integer(size))
print(sum(size == "medium"))
```

Output:
```text
[1] 1 2 1
[1] 10 20 10
[1] "low, medium, high"
[1] 1 3 1
[1] 0
```

Question: You convert a factor with the values 10 and 20 to numbers and get 1 and 2. What happened?
Answer: A factor stores codes that point at its levels, and as.numeric returned those codes. Convert the factor to text first and then to numbers.

## Functions, scope and lazy arguments
In R you can pass functions around like other values. A function looks up a name in its own body first and then in the place where the function was defined, not where it was called. Arguments are lazy: R works one out only when the body first uses it. That is why a default can refer to another argument, and why an error in an argument may never appear. Assigning inside a function changes only a local copy. To make functions that remember a value, return a function from a function. Call `force()` on the value first, so it is fixed at once and not at some later time.

```r
scale_by <- function(x, factor = stop("factor is needed")) {
  if (length(x) == 0) return("nothing to do")
  x * factor
}
print(scale_by(numeric(0)))
print(scale_by(c(1, 2), 10))

make_adder <- function(n) {
  force(n)
  function(x) x + n
}
add_five <- make_adder(5)
print(add_five(1))
```

Output:
```text
[1] "nothing to do"
[1] 10 20
[1] 6
```

Question: A function is called with an argument that would cause an error, but no error appears. How can that be?
Answer: R works out an argument only when the body uses it for the first time. If the function returns before that, the argument is never evaluated and its error never happens.

# Advanced

## Copies and growing vectors
R acts as if every assignment copies the data, but it waits: two names share one object until one of them is changed. This is copy on modify. It makes functions safe, since they cannot change your vector by accident. It also explains slow code. A loop with `x <- c(x, value)` builds a completely new vector on each pass, so the total work grows with the square of the length. Create the full vector first with `numeric(n)` and fill it in, or use one operation on the whole vector. Environments are the exception. They are not copied, so a change made in a function is seen everywhere. Objects from the R6 package work this way too.

```r
change_first <- function(v) {
  v[1] <- 99
  v
}
a <- c(5, 6)
b <- change_first(a)
print(a)
print(b)

squares <- numeric(5)
for (i in seq_along(squares)) squares[i] <- i^2
print(squares)

box <- new.env()
box$count <- 1
raise <- function(e) e$count <- e$count + 1
raise(box)
print(box$count)
```

Output:
```text
[1] 5 6
[1] 99  6
[1]  1  4  9 16 25
[1] 2
```

Question: Why is a loop that adds one element at a time with c() slow for long vectors?
Answer: Each call to c() creates a new vector and copies all earlier elements, so the total work grows with the square of the length. Create the vector at its full length first, or use a vectorized operation.

## S3 classes and method choice
S3 is the simplest object system in R and the one behind `print`, `summary` and `plot`. A generic function calls `UseMethod`, which looks at the class of the first argument and calls the function named `generic.class`. The class is only an attribute, a vector of names tried from left to right, with `default` at the end. `NextMethod()` passes the call on to the next one. S3 is short and flexible, but R checks nothing. You can give any object any class, and a missing field shows up only when a method fails. So write a small constructor function that checks its input. S4 adds formal checks when you need them.

```r
describe <- function(x) UseMethod("describe")
describe.default <- function(x) "a thing"
describe.square <- function(x) paste("square with side", x$side)
describe.tile <- function(x) paste("tile,", NextMethod())

new_square <- function(side, class = character()) {
  stopifnot(is.numeric(side), side > 0)
  structure(list(side = side), class = c(class, "square"))
}

print(describe(new_square(3)))
print(describe(new_square(2, class = "tile")))
print(describe("text"))
```

Output:
```text
[1] "square with side 3"
[1] "tile, square with side 2"
[1] "a thing"
```

Question: How does R choose which function to run when you call print on an object?
Answer: print is a generic. It looks at the object's class vector from left to right and calls the first matching method, such as print.square. If none matches, it uses print.default.

## Code that captures its arguments
Some functions let you write a column name without quotes, as in `subset(orders, total > 30)`. They can do this because arguments are lazy: `substitute()` takes the unevaluated code, and `eval()` runs it with the data frame as the first place to look for names. This is called non-standard evaluation. It is pleasant at the console and risky inside other functions. If a column and a local variable share a name, the column wins without a warning. Wrapping such a function is also hard, because it captures the name of your argument instead of its content. In package code, prefer `orders[["total"]]` with the column name as text. In the tidyverse, use `{{ column }}` to pass a column through.

```r
keep_rows <- function(data, condition) {
  code <- substitute(condition)
  chosen <- eval(code, data, parent.frame())
  data[chosen, ]
}

orders <- data.frame(id = 1:3, total = c(40, 25, 60))
limit <- 30
print(keep_rows(orders, total > limit)$id)

total <- 1000
print(keep_rows(orders, total > 50)$id)
```

Output:
```text
[1] 1 3
[1] 3
```

Question: Why is a function that captures unquoted column names risky inside other functions?
Answer: It looks up names in the data first, so a column can quietly replace a local variable with the same name. It also captures the code you wrote and not its value, so passing a column name through your own function fails unless you take extra steps.
