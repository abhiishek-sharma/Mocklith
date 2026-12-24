---
title: How R works inside
level: advanced
---

## Scope, lazy arguments and captured code
Two features make R different from most languages. An argument is not worked out until it is needed, and a function can look at the code of its arguments. They explain why `subset(orders, total > 30)` works without quotes, and also some of the strangest bugs in R.

### Where R looks for a name

A function looks up a name in its own body first, and then in the place where the function was **defined**, not where it was called. This is **lexical scoping**.

```r
rate <- 2
convert <- function(x) x * rate

run <- function() {
  rate <- 100
  convert(5)
}
print(run())
```

Output:
```text
[1] 10
```

`convert` was defined at the top level, so it finds the `rate` there. The 100 inside `run` is invisible to it. Names that a function needs should be arguments. Then its result depends only on the call.

The place where names live is called an **environment**. Each call of a function creates a new one, and it points to the environment in which the function was defined. The chain ends at the global environment and the loaded packages.

### Functions that remember

A function that is returned by another function keeps that environment. It is called a **closure**. The arrow `<<-` changes a name in the outer environment instead of making a local one.

```r
make_counter <- function(start) {
  force(start)
  count <- start
  function() {
    count <<- count + 1
    count
  }
}
next_id <- make_counter(10)
first <- next_id()
print(c(first, next_id()))

adders <- list()
for (i in 1:3) adders[[i]] <- function(x) x + i
print(adders[[1]](10))
```

Output:
```text
[1] 11 12
[1] 13
```

The last line shows a trap. All three functions look up the same `i`, and after the loop it is 3. Build such functions with a maker function, as above, so that each has its own value. Outside of closures, avoid `<<-`, because it changes objects that the reader does not see in the call.

### Lazy arguments

R stores an argument as a **promise**: the code plus the place where it should run. The code runs when the body uses the argument for the first time. So a default can refer to another argument, and an error in an argument may never appear.

```r
scale_by <- function(x, factor = stop("factor is needed")) {
  if (length(x) == 0) return("nothing to do")
  x * factor
}
print(scale_by(numeric(0)))
print(scale_by(c(1, 2), 10))
```

Output:
```text
[1] "nothing to do"
[1] 10 20
```

The first call never touches `factor`, so its `stop` does not run. When a maker function must fix a value at once, call `force(value)` first, as in `make_counter`. Otherwise the promise runs later, when the outside value may have changed.

### Code that captures its arguments

Since an argument is code until it is used, a function can take that code with `substitute()` and run it somewhere else with `eval()`. This is **non-standard evaluation**. `subset`, `lm` and dplyr use it to let you write column names without quotes.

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

`eval` looks for names in `data` first and then in the calling place, `parent.frame()`. So `total` is the column, and `limit` comes from outside. In the second call the column wins over the variable `total`, without a warning.

This is pleasant at the console and risky inside other functions. If your own function has an argument `column` and passes it to `subset`, then `subset` sees the word `column` and not the name behind it. There are two ways out. Use text with double brackets, as in `orders[[column]]`. Or, in the tidyverse, pass the argument through with double braces:

```r
total_by <- function(data, group) {
  data |>
    group_by({{ group }}) |>
    summarise(total = sum(total))
}
total_by(orders, city)
```

If the column name arrives as text, dplyr code uses `.data[[name]]`.

### Exercise

Write `make_discount(percent)`, which returns a function that lowers a price by that percent. `half <- make_discount(50)` and then `half(80)` returns 40.

### Solution

```r
make_discount <- function(percent) {
  force(percent)
  function(price) price * (100 - percent) / 100
}
half <- make_discount(50)
print(half(80))
print(sapply(c(100, 60), make_discount(10)))
```

Output:
```text
[1] 40
[1] 90 54
```

### Key points

- A name is looked up where the function was defined, not where it was called.
- A closure keeps the environment in which it was made, and `<<-` changes a value there.
- Arguments are evaluated on first use, and `force` evaluates them now.
- Functions that capture unquoted names are easy to call by hand and hard to wrap in your own functions.

### Questions

Question: A function is called with an argument that would cause an error, but no error appears. How can that be?
Answer: R works out an argument only when the body uses it for the first time. If the function returns before that, the argument is never evaluated and its error never happens.

Question: Why is a function that captures unquoted column names risky inside other functions?
Answer: It looks up names in the data first, so a column can quietly replace a local variable with the same name. It also captures the code you wrote and not its value, so passing a column name through your own function fails unless you take extra steps.

Question: What is a closure in R, and what is it used for?
Answer: It is a function together with the environment in which it was created. It can use and keep values from there after the outer function has ended. Typical uses are function makers, counters and caches.

Question: What does the operator <<- do, and why should you use it rarely?
Answer: It assigns to an existing name in an enclosing environment, or creates a global one if none exists. The change is not visible in the function call, so code becomes hard to follow and test. Inside a closure that keeps state it is fine.

## Copies, memory and speed
"R is slow" is half true. An R loop over ten million numbers is slow, and one call such as `sum(x)` is as fast as in most languages. When you know what R copies and where the time goes, most slow scripts can be made fast with a few changes.

### Copy on modify

R acts as if every assignment copies the data, but it waits. Two names share one object until one of them is changed. This is **copy on modify**. It makes functions safe, because they cannot change your vector by accident.

```r
change_first <- function(v) {
  v[1] <- 99
  v
}
a <- c(5, 6)
b <- change_first(a)
print(a)
print(b)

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
[1] 2
```

Environments are the exception. They are not copied, so a change made in a function is seen everywhere. Objects from the package R6 and data.table's `:=` also change in place.

### Growing a vector is slow

A loop with `x <- c(x, value)` builds a completely new vector on each pass. For n values, about n * n / 2 elements are copied. With 1,000 values you will not notice. With 100,000 you will.

```r
grow <- function(n) {
  out <- c()
  for (i in seq_len(n)) out <- c(out, i^2)
  out
}
fill <- function(n) {
  out <- numeric(n)
  for (i in seq_len(n)) out[i] <- i^2
  out
}
print(identical(grow(100), fill(100)))
print(identical(fill(100), seq_len(100)^2))
```

Output:
```text
[1] TRUE
[1] TRUE
```

All three give the same numbers. `fill` creates the full vector first, so nothing moves. The last form has no R loop at all and is the fastest and the shortest. The same holds for tables: do not call `rbind` on each pass. Collect the pieces in a list and combine them once with `do.call(rbind, pieces)`.

### Measure first

| Tool | Use |
|---|---|
| `system.time(expr)` | time of one run, read the value "elapsed" |
| `bench::mark(a, b)` | compare small pieces of code many times |
| `Rprof()` and `summaryRprof()` | find which functions take the time |
| `profvis::profvis(expr)` | the same as an interactive picture |
| `object.size(x)` | memory used by one object |

Find the slowest place before you change anything. In most scripts it is one or two lines.

### Ways to make it faster, in order

1. Do less. Filter rows and drop columns early, and do not repeat work inside a loop that could be done once before it.
2. Use a vectorized function: `rowSums` for sums per row, `cumsum`, `pmax`, `ifelse`, or a logical index.
3. Use a fast package: `data.table` for grouping and joins, `fread` for files.
4. Write the inner loop in C++ with Rcpp.
5. Use several cores with `parallel` or `future`, when the pieces are independent and each takes long enough.

```r
library(Rcpp)
cppFunction("
  double sum_positive(NumericVector x) {
    double total = 0;
    for (double v : x) if (v > 0) total += v;
    return total;
  }
")
sum_positive(c(3, -1, 4))
```

`cppFunction` compiles the text and gives you a normal R function. It needs a C++ compiler on the computer. The call returns 7. More cores do not help with small tasks, because sending data to the workers takes time as well.

### Memory

R keeps all data in memory. A double takes 8 bytes and an integer 4, so 10 million rows with 10 double columns need about 800 MB, and a step that copies the table needs that again for a while. Remove large objects with `rm(x)` when you are done. The memory is freed by the **garbage collector**, which runs by itself, so calling `gc()` is rarely needed. For data larger than memory, let a database do the grouping, or use packages such as `arrow` and `duckdb`, which read only the columns and rows that you ask for.

### Exercise

This function is slow for long vectors. Rewrite it without a loop: it sets every negative value to 0 and returns the running total.

```r
running <- function(x) {
  out <- c()
  total <- 0
  for (v in x) {
    if (v < 0) v <- 0
    total <- total + v
    out <- c(out, total)
  }
  out
}
```

### Solution

```r
running <- function(x) cumsum(pmax(x, 0))
print(running(c(2, -5, 3, 4)))
```

Output:
```text
[1] 2 2 5 9
```

`pmax` compares two vectors element by element and keeps the larger value. `max` would return a single number.

### Key points

- Two names share data until one is changed, and then R copies.
- Growing an object inside a loop copies it again and again, so create it at full size or collect pieces in a list.
- Measure with a profiler before you change code.
- Prefer less work, then vectorized functions, then fast packages, then C++, then more cores.

### Questions

Question: Why is a loop that adds one element at a time with c() slow for long vectors?
Answer: Each call to c() creates a new vector and copies all earlier elements, so the total work grows with the square of the length. Create the vector at its full length first, or use a vectorized operation.

Question: Does R pass arguments by value or by reference?
Answer: It behaves like passing by value, because changes in a function do not reach the caller. Inside, R shares the data and copies it only when it is modified. Environments, and objects built on them such as R6, are shared by reference.

Question: A script takes an hour. What do you do first?
Answer: I profile it with Rprof or profvis to see where the time goes. Usual causes are objects that grow in a loop, row by row work on data frames, and repeated calculations. I fix the largest one, check that the result is unchanged, and measure again.

Question: Your table does not fit in memory. What are your options in R?
Answer: Read only the needed columns and rows, or let a database group the data and fetch the summary. Packages such as arrow and duckdb work on files directly. If each part can be handled alone, I process the file in pieces.

## S3, S4 and R6 classes
Type `print(x)` for a number, a data frame or a model, and each looks different. The same function name does the right thing for each kind of object. The mechanism behind this is S3, the simplest object system in R and the one you will use most.

### How S3 chooses a method

A **generic** function calls `UseMethod`. That looks at the class of the first argument and calls the function named `generic.class`. The class is only an attribute, a vector of names tried from left to right, with `default` at the end. `NextMethod()` passes the call on to the next one.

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

`structure` attaches attributes to a value, here the class. A tile has the class vector `c("tile", "square")`, so it is a square with something extra. That is inheritance in S3.

R checks nothing. You can give any object any class, and a missing field shows up only when a method fails. So write a small **constructor**, such as `new_square`, that checks its input, and make objects only through it.

### Methods for existing generics

You can add methods to functions that R already has. Good ones to write are `print`, `format` and `summary`. Operators are generic too.

```r
new_money <- function(amount, currency = "EUR") {
  stopifnot(is.numeric(amount), length(currency) == 1)
  structure(list(amount = amount, currency = currency), class = "money")
}
format.money <- function(x, ...) sprintf("%.2f %s", x$amount, x$currency)
print.money <- function(x, ...) {
  cat("<money>", format(x), "\n")
  invisible(x)
}
"+.money" <- function(e1, e2) {
  stopifnot(e1$currency == e2$currency)
  new_money(e1$amount + e2$amount, e1$currency)
}

price <- new_money(4.5)
price
print(format(price + new_money(10)))
```

Output:
```text
<money> 4.50 EUR
[1] "14.50 EUR"
```

The line `price` alone calls `print.money`, because R prints the result of a top level line. A print method returns its object with `invisible`, so that it can be used in a pipe. Keep the arguments of the generic, including `...`.

`methods("print")` lists the methods of a generic, and `methods(class = "lm")` those of a class. `unclass(x)` removes the class, so you see the raw list inside. Test for a class with `inherits(x, "money")`, not with `class(x) == "money"`, because the class can have several names.

### S4 for formal checks

S4 declares its fields, called **slots**, with types, and it can check an object. A method can depend on the classes of several arguments.

```r
setClass("Account",
  slots = c(owner = "character", balance = "numeric"),
  validity = function(object) {
    if (any(object@balance < 0)) "balance is negative" else TRUE
  }
)
setGeneric("deposit", function(account, amount) standardGeneric("deposit"))
setMethod("deposit", "Account", function(account, amount) {
  account@balance <- account@balance + amount
  validObject(account)
  account
})

mina <- deposit(new("Account", owner = "Mina", balance = 10), 5)
print(mina@balance)
print(tryCatch(
  new("Account", owner = "Omar", balance = -1),
  error = function(e) "refused"
))
```

Output:
```text
[1] "deposit"
[1] 15
[1] "refused"
```

`setGeneric` prints the name it created, which is the first line. Slots are read with `@`. S4 is common in packages for biology and for sparse matrices.

### R6 for shared objects

S3 and S4 objects follow copy on modify, so a method must return the changed object. R6, a package, gives objects that change in place, as in Python or Java:

```r
library(R6)
Queue <- R6Class("Queue",
  public = list(
    items = list(),
    add = function(x) {
      self$items <- c(self$items, list(x))
      invisible(self)
    },
    size = function() length(self$items)
  )
)
q <- Queue$new()
q$add("a")$add("b")
q$size()   # 2
```

| System | Good for |
|---|---|
| S3 | almost everything, results of models, printing |
| S4 | strict types, methods on several arguments |
| R6 | things with state: a connection, a queue, a game |

### Exercise

Make a class `temperature` that stores degrees Celsius. Give it a constructor that refuses values below -273.15, and a `print` method that shows `21.5 C`.

### Solution

```r
temperature <- function(celsius) {
  stopifnot(is.numeric(celsius), celsius >= -273.15)
  structure(list(celsius = celsius), class = "temperature")
}
print.temperature <- function(x, ...) {
  cat(sprintf("%.1f C\n", x$celsius))
  invisible(x)
}
temperature(21.5)
bad <- try(temperature(-300), silent = TRUE)
print(inherits(bad, "try-error"))
```

Output:
```text
21.5 C
[1] TRUE
```

### Key points

- A generic looks at the class vector from left to right and calls `generic.class`, then `generic.default`.
- S3 checks nothing, so make objects through a constructor that does.
- Use `inherits(x, "name")` to test a class.
- S4 adds declared slots and validity checks, and R6 adds objects that change in place.

### Questions

Question: How does R choose which function to run when you call print on an object?
Answer: print is a generic. It looks at the object's class vector from left to right and calls the first matching method, such as print.square. If none matches, it uses print.default.

Question: What is the difference between S3 and S4?
Answer: S3 is informal: a class is an attribute and methods are found by name. S4 declares slots with types, can check validity, and can choose a method by the classes of several arguments. S3 is shorter and more common, and S4 fits when strict structure is worth the extra code.

Question: When would you use R6 instead of S3?
Answer: When an object has state that changes and is shared, such as a database connection or a running simulation. R6 objects are references, so a method changes the object in place. S3 objects are copied when modified, which suits plain values and results.

Question: What does NextMethod do?
Answer: It calls the method for the next class in the object's class vector, or the default. A method for a more specific class uses it to add something and then reuse the general behavior.

## Errors, debugging, tests and packages
A script that runs alone at night must do three things well: stop when something is wrong, say what is wrong, and be proven on small examples before it touches real data. R has all the tools for this.

### Signal and catch problems

`stop("...")` raises an error and ends the current work. `warning("...")` reports a problem but goes on. `message("...")` writes information to the error stream, so it does not mix with results. `tryCatch` runs code and lets you react.

```r
read_age <- function(text) {
  tryCatch(
    as.integer(text),
    warning = function(w) {
      cat("Problem:", conditionMessage(w), "\n")
      NA_integer_
    },
    finally = cat("checked", text, "\n")
  )
}
print(read_age("41"))
print(read_age("old"))
```

Output:
```text
checked 41
[1] 41
Problem: NAs introduced by coercion
checked old
[1] NA
```

If a warning is raised, the handler runs and its value becomes the result of `tryCatch`. The rest of the code inside is skipped. `finally` runs in every case. To clean up inside a function, `on.exit(close(con), add = TRUE)` is often simpler: it runs when the function ends, with or without an error.

Give an error a class when callers should tell it from others:

```r
find_user <- function(id) {
  if (id > 100) {
    stop(errorCondition(paste("no user", id), class = "not_found"))
  }
  paste("user", id)
}
print(tryCatch(find_user(500), not_found = function(e) conditionMessage(e)))
```

Output:
```text
[1] "no user 500"
```

Handlers for other errors are not affected, so a typing mistake inside `find_user` still stops the script. Do not catch every error only to continue. An empty handler hides the reason for a wrong result.

### Find a bug

| Tool | What it does |
|---|---|
| `traceback()` | after an error, lists the calls that led to it |
| `browser()` | stops at this line and gives you a console inside the function |
| `debugonce(f)` | opens the browser at the next call of `f` |
| `options(warn = 2)` | turns warnings into errors, so you find their source |
| `str(x)` | shows what an object really is |

In the browser, `n` runs the next line, `c` continues, and `Q` leaves. You can print and change every local value. Before you use a debugger, make the example smaller: cut the data to the few rows that still fail. This alone finds many bugs.

### Tests with testthat

For quick checks, `stopifnot(sum(shares) == 1)` in the script is already useful. For functions that you keep, write tests with the package testthat.

```r
library(testthat)

test_that("shares add up to one", {
  result <- shares(c(2, 6))
  expect_equal(result, c(0.25, 0.75))
  expect_equal(sum(result), 1)
})

test_that("shares refuses negative numbers", {
  expect_error(shares(c(-1, 2)), "negative")
})
```

`expect_equal` allows a tiny difference for decimal numbers, `expect_identical` does not. Test the normal case, an empty input, one element, missing values and wrong input. Those are where R functions usually fail.

### Turn functions into a package

A package is the normal way to share functions, also inside one team. It is a folder with fixed names:

```text
shares/
  DESCRIPTION        name, version, needed packages
  NAMESPACE          exported functions, written by a tool
  R/shares.R         the functions
  tests/testthat/    test files named test-*.R
  man/               help pages, written by a tool
```

The package `usethis` creates the parts, `devtools::test()` runs the tests, and `devtools::check()` runs the full set of checks that CRAN uses. Comments that start with `#'` above a function become its help page. In package code, write `stats::sd` or import the name, and never call `library()`.

### The same packages everywhere

A package update can change your result. The package `renv` keeps a separate library per project. `renv::init()` starts it, `renv::snapshot()` writes the exact versions to `renv.lock`, and `renv::restore()` installs them on another computer. Commit `renv.lock` together with the code.

When `Rscript` meets an error that nobody catches, it stops and returns a status that is not 0. A scheduler sees that as a failure. `commandArgs(trailingOnly = TRUE)` gives you the arguments from the command line.

### Exercise

Write `shares(x)`, which divides each number by the total. It must stop with the message "negative value" if any number is below 0, and return an empty vector for an empty input. Check it with `stopifnot`.

### Solution

```r
shares <- function(x) {
  if (any(x < 0)) stop("negative value")
  if (length(x) == 0) return(numeric(0))
  x / sum(x)
}

stopifnot(
  all.equal(shares(c(2, 6)), c(0.25, 0.75)),
  length(shares(numeric(0))) == 0
)
text <- tryCatch(shares(c(-1, 2)), error = conditionMessage)
print(text)
cat("all checks passed\n")
```

Output:
```text
[1] "negative value"
all checks passed
```

A handler can be any function that takes the condition, so `conditionMessage` fits directly.

### Key points

- `stop` for errors, `warning` for doubts, `message` for information.
- Catch only the errors you can handle, and give your own errors a class.
- Use `traceback` to see where it failed and `browser` to look inside.
- Test empty input, missing values and wrong input, not only the normal case.
- `renv.lock` records exact package versions, so a project can be rebuilt.

### Questions

Question: What is the difference between try and tryCatch?
Answer: try runs code and returns an object of class try-error if it fails, so the script goes on. tryCatch lets you give a handler for each kind of condition, such as error or warning, and a finally part that always runs. tryCatch is more precise.

Question: How do you find the source of a warning that appears at the end of a long script?
Answer: Set options(warn = 2), which turns warnings into errors. The script then stops at the line that causes it, and traceback shows the calls that led there.

Question: How do you make sure that an R analysis gives the same result in two years?
Answer: Keep raw data and scripts under version control, record package versions with renv, note the R version, and set the random seed. The whole analysis should run from one script in a fresh session.

Question: Why should package code not call library()?
Answer: library changes the search path of the user's session, so it can hide other functions. A package lists what it needs in DESCRIPTION and uses package::function or imports the names in NAMESPACE.
