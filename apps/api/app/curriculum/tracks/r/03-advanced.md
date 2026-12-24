---
title: In depth
level: advanced
---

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

### Key points

- Each call to c() creates a new vector and copies all earlier elements, so the total work grows with the square of the length.

### Questions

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

### Key points

- print is a generic.

### Questions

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

### Key points

- It looks up names in the data first, so a column can quietly replace a local variable with the same name.

### Questions

Question: Why is a function that captures unquoted column names risky inside other functions?
Answer: It looks up names in the data first, so a column can quietly replace a local variable with the same name. It also captures the code you wrote and not its value, so passing a column name through your own function fails unless you take extra steps.
