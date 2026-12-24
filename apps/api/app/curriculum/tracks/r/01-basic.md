---
title: The basics
level: basic
---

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

### Key points

- R repeats the shorter vector until it matches the longer one.

### Questions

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

### Key points

- Selecting one column with square brackets returns a plain vector instead of a data frame.

### Questions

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

### Key points

- NA means unknown, so comparing anything with it gives NA and not TRUE.

### Questions

Question: Why does x == NA not find the missing values?
Answer: NA means unknown, so comparing anything with it gives NA and not TRUE. Use is.na, which returns TRUE for each missing element.
